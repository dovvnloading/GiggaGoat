import { AudioEngine, localAudioSettings } from '../audio';
import { BILLY_ISLE_RECORDINGS } from '../audio/soundtrack-assets';
import { GameAudio } from './GameAudio';
import { Game } from './Game';
import { GameView } from './GameView';
import { GameMenu } from './GameMenu';
import { CharacterSaveSession, DEFAULT_SETTINGS, characterSaveKey, loadDeviceSettings } from './Persistence';
import { activeCharacter } from './CharacterSlots';
import { createGameRenderer } from './game-renderer';

/** Browser entry; Game itself remains usable headlessly without this module. */
export async function bootGame(host: HTMLElement): Promise<{
  game: Game; view: GameView; menu: GameMenu; audio: AudioEngine; dispose: () => void;
}> {
  const renderer = await createGameRenderer();
  let viewOwnsRenderer = false;
  const initial = host.querySelector<HTMLElement>('[data-boot]');
  const loading = initial ?? document.createElement('div');
  if (!initial) {
    loading.className = 'gg-boot';
    loading.setAttribute('role', 'status');
    loading.textContent = 'Loading Billy Isle';
    host.appendChild(loading);
  }
  try {
    const character = activeCharacter();
    const session = new CharacterSaveSession(characterSaveKey(character.id));
    const save = session.loaded;
    let game: Game;
    try {
      game = await Game.create({ progress: save?.progress });
    } catch (error) {
      // A nested subsystem can reject a snapshot whose envelope was valid.
      // Retain the original bytes and allow the player to choose another slot.
      if (!save) throw error;
      session.protectDamagedSave();
      game = await Game.create();
    }
    // Exactly one lazily-unlocked audio engine for the island's lifetime.
    // The game's versioned save owns the three exposed volume controls; on
    // first boot, initialize those controls from the audio lane's own store.
    const audio = new AudioEngine({
      seed: game.island.seed, storage: localAudioSettings(), recordedAssets: BILLY_ISLE_RECORDINGS,
    });
    const gameAudio = new GameAudio(game, audio);
    const settings = {
      ...(save?.settings ?? {
        ...DEFAULT_SETTINGS,
        volume: audio.settings.master,
        musicVolume: audio.settings.music,
        effectsVolume: audio.settings.sfx,
      }),
      ...loadDeviceSettings(),
    };
    const onVisibility = (): void => gameAudio.setHidden(document.hidden);
    const unbindUnlock = audio.unlockOnFirstInput(window, onVisibility);
    loading.remove();
    try {
      const view = new GameView(host, game, renderer, gameAudio, character.variant);
      viewOwnsRenderer = true;
      document.addEventListener('visibilitychange', onVisibility);
      onVisibility();
      try {
        const menu = new GameMenu(host, game, view, settings, gameAudio, character, session);
        return {
          game, view, menu, audio,
          dispose: () => {
            menu.dispose();
            document.removeEventListener('visibilitychange', onVisibility);
            unbindUnlock();
            view.dispose();
            gameAudio.dispose();
            audio.dispose();
            game.dispose();
          },
        };
      } catch (error) {
        document.removeEventListener('visibilitychange', onVisibility);
        view.dispose();
        throw error;
      }
    } catch (error) {
      unbindUnlock();
      gameAudio.dispose();
      audio.dispose();
      game.dispose();
      throw error;
    }
  } finally {
    loading.remove();
    if (!viewOwnsRenderer) renderer.dispose();
  }
}
