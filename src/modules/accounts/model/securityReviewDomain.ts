export interface SecurityReview {
  activeUsers: number;
  activeAdmins: number;
  usersWithoutPassword: string[];
  /** Ausente en servidores que no ofrecen el código del teléfono. */
  adminsWithoutSecondFactor?: string[];
  /** Ausente en servidores anteriores. */
  cloudKeyMismatch?: boolean;
  initialPinInUse: boolean;
  databaseSuperuser: boolean;
}

/** Explica cada riesgo y qué hacer. Vacío si no hay nada que corregir. */
export function describeSecurityReview(review: SecurityReview): string[] {
  const notices: string[] = [];
  if (review.initialPinInUse) {
    notices.push("El PIN de la instalación todavía abre una cuenta. Cámbialo en «Mi cuenta».");
  }
  if (review.activeUsers > 1 && review.activeAdmins === review.activeUsers) {
    notices.push(
      `Las ${review.activeUsers} cuentas activas son de administrador. Asigna a cada persona sólo el rol que necesita.`,
    );
  }
  if (review.usersWithoutPassword.length > 0) {
    notices.push(
      `Sin contraseña no se puede entrar en la nube: ${review.usersWithoutPassword.join(", ")}.`,
    );
  }
  if (review.cloudKeyMismatch) {
    notices.push(
      "La nube no recibe los PIN ni pide el código del teléfono: su clave interna (PIN_PEPPER) es distinta. Pide a quien instala el sistema que la iguale.",
    );
  }
  if (review.adminsWithoutSecondFactor?.length) {
    notices.push(
      `Administradores sin código del teléfono: ${review.adminsWithoutSecondFactor.join(", ")}. Cada persona lo activa en «Mi cuenta».`,
    );
  }
  if (review.databaseSuperuser) {
    notices.push(
      "La base de datos usa su cuenta con todos los permisos. Pide a quien instala el sistema que la proteja.",
    );
  }
  return notices;
}
