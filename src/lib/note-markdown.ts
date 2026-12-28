import { Highlight } from "@tiptap/extension-highlight";
import { Image } from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";

export const NOTE_CONTENT_EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, linkOnPaste: true },
  }),
  Highlight,
  Image.configure({ inline: false, allowBase64: true }),
  TaskList,
  TaskItem.configure({
    nested: true,
    HTMLAttributes: {
      "data-type": "taskItem",
      class: "task-list-item",
    },
  }),
  Table.configure({ resizable: false }),
  TableRow,
  TableCell,
  TableHeader,
];
