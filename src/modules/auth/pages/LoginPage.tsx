import { useLogin } from "../hooks/useLogin";
import { usePinLoginAvailable } from "../hooks/usePinLoginAvailable";
import { AuthLayout } from "../ui/AuthLayout";
import { BrandingPanel } from "../ui/BrandingPanel";
import { LoginForm } from "../ui/LoginForm";
import { SecondFactorForm } from "../ui/SecondFactorForm";

const Login = () => {
  const {
    credentials,
    showPassword,
    remember,
    error,
    loading,
    handleChange,
    handleLogin,
    awaitingPasscode,
    cancelPasscode,
    setRemember,
    togglePasswordVisibility,
    clearError,
    pinLockoutTime,
    loginLockoutTime,
  } = useLogin();
  const pinLoginAvailable = usePinLoginAvailable();

  return (
    <AuthLayout error={error} onClearError={clearError}>
      <BrandingPanel
        title={
          <>
            Sistema
            <br />
            de Facturación
          </>
        }
        subtitle="Administra todas tus ventas, inventarios y clientes de manera rápida y segura."
        compactMobile
      />
      {awaitingPasscode ? (
        <SecondFactorForm
          loading={loading}
          onSubmit={(passcode) => void handleLogin(passcode)}
          onBack={cancelPasscode}
        />
      ) : (
        <LoginForm
          credentials={credentials}
          showPassword={showPassword}
          remember={remember}
          loading={loading}
          handleChange={handleChange}
          handleLogin={() => void handleLogin()}
          setRemember={setRemember}
          togglePasswordVisibility={togglePasswordVisibility}
          lockoutTime={loginLockoutTime}
          pinLockoutTime={pinLockoutTime}
          pinLoginAvailable={pinLoginAvailable}
        />
      )}
    </AuthLayout>
  );
};

export default Login;
