/**
 * What the Android back button does, in order:
 *
 *  1. close the open dialog;
 *  2. otherwise act as the Escape key, which the shared app already maps to "close the menu, the
 *     find bar or the selection, leave the tool, leave full screen, leave the reader";
 *  3. otherwise (nothing was left to close, so the reader is on the library) exit the app.
 *
 * Reusing Escape keeps one set of rules for the keyboard and the back button, so a panel the app
 * adds later closes with back too, without this file learning about it.
 */
export type BackResult = "handled" | "exit";

function isEditable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName);
}

export function handleBack(doc: Document = document): BackResult {
  // A dialog turns everything behind it inert, so it comes first. Its own `cancel` handler decides
  // whether it may close (the app keeps state in step with what is shown).
  const dialog = doc.querySelector<HTMLDialogElement>("dialog[open]");
  if (dialog) {
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    return "handled";
  }

  const active = doc.activeElement;
  const target = active instanceof HTMLElement && active !== doc.body ? active : doc.body;

  // The key event is "used" when something calls preventDefault (the reader does for every key
  // it acts on) or stops it before it reaches the document (a menu or a text field closing itself).
  let reachedDocument = false;
  const probe = () => {
    reachedDocument = true;
  };
  doc.addEventListener("keydown", probe);
  const key = new KeyboardEvent("keydown", {
    key: "Escape",
    code: "Escape",
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(key);
  doc.removeEventListener("keydown", probe);
  if (key.defaultPrevented || !reachedDocument) return "handled";

  // Back inside a text field first leaves the field (and hides the keyboard).
  if (isEditable(active)) {
    active.blur();
    return "handled";
  }
  return "exit";
}
