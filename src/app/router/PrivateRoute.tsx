import { Navigate } from "react-router-dom";
import {
  useAuth,
  type PermissionCode,
  type UserRole,
} from "../../modules/auth";

interface PrivateRouteProps {
  element: JSX.Element;
  allowMotorizado?: boolean;
  allowedRoles?: UserRole[];
  requiredPermissions?: PermissionCode[];
  matchAny?: boolean;
}

const PrivateRoute = ({
  element,
  allowMotorizado = false,
  allowedRoles,
  requiredPermissions,
  matchAny = false,
}: PrivateRouteProps) => {
  const { isLoggedIn, role, hasPermission } = useAuth();
  if (!isLoggedIn) return <Navigate to="/" replace />;
  if (role === "motorizado" && !allowMotorizado) {
    return <Navigate to="/home" replace />;
  }
  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return <Navigate to="/home" replace />;
  }
  const allowed =
    !requiredPermissions?.length ||
    (matchAny
      ? requiredPermissions.some((permission) => hasPermission(permission))
      : hasPermission(...requiredPermissions));
  if (!allowed) {
    return <Navigate to="/home" replace />;
  }
  return element;
};

export default PrivateRoute;

