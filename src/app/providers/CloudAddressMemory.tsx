import { useEffect } from "react";
import { useAuth } from "../../modules/auth";

/** Al iniciar sesión, la aplicación de escritorio recuerda el enlace de la nube del negocio. */
export function CloudAddressMemory() {
  const { isLoggedIn } = useAuth();

  useEffect(() => {
    if (!isLoggedIn || !window.runtimeConfig?.rememberServer) return;
    // Se carga aparte para no incluir la pantalla de servidores en el arranque.
    void import("../../modules/contingency")
      .then((module) => module.rememberCloudAddress())
      // Un servidor anterior no ofrece esta consulta; se conserva lo que ya estaba guardado.
      .catch(() => undefined);
  }, [isLoggedIn]);

  return null;
}
