const PACE = 48;
/** Reveals a line of text letter by letter. The hidden part keeps its place, so the words never jump to a new line. */
export class Typist {
  private frame = 0; private line?: { shown: Text; rest: HTMLElement; text: string; at: number; begun: number };

  start(target: HTMLElement | null): void {
    this.finish(); const text = target?.textContent ?? ''; if (!target || !text) return;
    // Screen readers get the whole line at once.
    target.setAttribute('aria-label', text); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const shown = document.createTextNode(''), rest = document.createElement('span'); rest.style.visibility = 'hidden'; rest.textContent = text; target.replaceChildren(shown, rest);
    this.line = { shown, rest, text, at: 0, begun: performance.now() }; this.frame = requestAnimationFrame(this.tick);
  }
  /** Shows everything now. True if there was anything left to show. */
  finish(): boolean {
    const { line } = this; if (!line) return false;
    cancelAnimationFrame(this.frame); line.shown.data = line.text; line.rest.remove(); this.line = undefined; return true;
  }
  private readonly tick = (now: number): void => {
    const { line } = this; if (!line) return;
    line.at = Math.floor((now - line.begun) / 1000 * PACE); if (line.at >= line.text.length) { this.finish(); return; }
    line.shown.data = line.text.slice(0, line.at); line.rest.textContent = line.text.slice(line.at); this.frame = requestAnimationFrame(this.tick);
  };
}
