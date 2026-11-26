import { useEffect } from "react";
import { useStoreApi } from "@xyflow/react";
export function SelectionHandoffController({ signal }: { signal: number }) {
  const storeApi = useStoreApi();
  useEffect(() => {
    storeApi.setState({ nodesSelectionActive: false });
  }, [signal, storeApi]);
  return null;
}
