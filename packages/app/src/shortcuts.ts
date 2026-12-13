export interface ShortcutGroup {
  title: string;
  items: { keys: string[][]; label: string }[];
}

/** Every keyboard shortcut of the reader. The help dialog is drawn from this list. */
export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: "Move around",
    items: [
      { keys: [["Page Down"], ["→"]], label: "Next page" },
      { keys: [["Page Up"], ["←"]], label: "Previous page" },
      { keys: [["Home"], ["End"]], label: "First or last page" },
      { keys: [["↑"], ["↓"]], label: "Scroll" },
      { keys: [["Ctrl", "G"]], label: "Go to page" },
      { keys: [["Ctrl", "F"]], label: "Find in document" },
    ],
  },
  {
    title: "View",
    items: [
      { keys: [["+"], ["Ctrl", "+"]], label: "Zoom in" },
      { keys: [["−"], ["Ctrl", "−"]], label: "Zoom out" },
      { keys: [["0"], ["Ctrl", "0"]], label: "Actual size" },
      { keys: [["R"], ["Ctrl", "]"]], label: "Rotate clockwise" },
      {
        keys: [
          ["Shift", "R"],
          ["Ctrl", "["],
        ],
        label: "Rotate counterclockwise",
      },
    ],
  },
  {
    title: "Mark",
    items: [
      { keys: [["H"]], label: "Highlight tool" },
      { keys: [["D"]], label: "Draw tool" },
      { keys: [["T"]], label: "Add text tool" },
      { keys: [["E"]], label: "Erase tool" },
      { keys: [["1–5"]], label: "Highlight the selection in a color" },
      { keys: [["Esc"]], label: "Leave the tool, clear the selection" },
    ],
  },
  {
    title: "Document",
    items: [
      { keys: [["B"]], label: "Bookmark this page, or remove its bookmark" },
      { keys: [["Ctrl", "S"]], label: "Save with highlights and drawings" },
      { keys: [["Ctrl", "P"]], label: "Print" },
      { keys: [["?"]], label: "Show this list" },
      { keys: [["Esc"]], label: "Back to the library" },
    ],
  },
];
