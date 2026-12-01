import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { installTextSelectionGuards } from "./app/text-selection";

const removeTextSelectionGuards = installTextSelectionGuards();
import.meta.hot?.dispose(removeTextSelectionGuards);
import { MachineTemplateEditor } from "./factory/machines/MachineTemplateDialog";

createRoot(document.getElementById("root")!).render(<MachineTemplateEditor />);
