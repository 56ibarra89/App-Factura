import { useEffect, useState } from "react";
import { usersGateway } from "../api/usersGateway";
import { describeSecurityReview } from "../model/securityReviewDomain";
import type { UserAccount } from "../model/account.types";

/** Se vuelve a consultar cuando cambian las cuentas. */
export function useSecurityReview(users: UserAccount[]): string[] {
  const [notices, setNotices] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    usersGateway
      .getSecurityReview()
      .then((review) => {
        if (active) setNotices(describeSecurityReview(review));
      })
      .catch(() => {
        // Un servidor anterior no la ofrece y no todos los roles pueden verla.
        if (active) setNotices([]);
      });
    return () => {
      active = false;
    };
  }, [users]);

  return notices;
}
