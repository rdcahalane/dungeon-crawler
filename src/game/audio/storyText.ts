/** Whether the narrator's written room card is shown. Saved on the device (`dc-story-text`); default ON. The voice is separate. */
export const STORY_TEXT_KEY = "dc-story-text";

let memory = true;

/** The saved choice, falling back to this run's choice when storage is unavailable. */
export function storyTextShown(): boolean {
  try {
    const v = window.localStorage.getItem(STORY_TEXT_KEY);
    if (v) return v !== "off";
  } catch { /* use memory */ }
  return memory;
}

export function setStoryText(on: boolean): void {
  memory = on;
  try { window.localStorage.setItem(STORY_TEXT_KEY, on ? "on" : "off"); } catch { /* lasts this run only */ }
}
