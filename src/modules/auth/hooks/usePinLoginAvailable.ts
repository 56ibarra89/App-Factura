import { useEffect, useState } from "react";
import { probeServerIdentity } from "../../../shared/api";

/** La nube no abre sesión con PIN. Sin respuesta se ofrece: decide siempre el servidor. */
export function usePinLoginAvailable(): boolean {
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    let active = true;
    void probeServerIdentity().then((identity) => {
      if (active) setAvailable(identity?.pinLoginEnabled !== false);
    });
    return () => {
      active = false;
    };
  }, []);

  return available;
}
