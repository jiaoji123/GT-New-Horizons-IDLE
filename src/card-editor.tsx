import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { MachineTemplateEditor } from "./factory/machines/MachineTemplateDialog";

createRoot(document.getElementById("root")!).render(<MachineTemplateEditor />);
