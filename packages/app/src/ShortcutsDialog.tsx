import { SHORTCUTS } from "./shortcuts";
import { Dialog } from "./ui/Dialog";

/** The reader's keyboard shortcuts, opened with `?`. */
export function ShortcutsDialog({ onClose }: { onClose(): void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} size="medium">
      <div className="gm-shortcuts">
        {SHORTCUTS.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <dl>
              {group.items.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>
                    {item.keys.map((combo, i) => (
                      <span key={i} className="gm-combo">
                        {i > 0 && <span className="gm-or"> or </span>}
                        {combo.map((k, j) => (
                          <kbd key={j}>{k}</kbd>
                        ))}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
