import { useState, useEffect, ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../model/AuthContext";
import { localStore } from "../../../shared/storage";

export const useLogin = () => {
  const navigate = useNavigate();
  const {
    isLoggedIn,
    loading,
    error,
    login,
    clearError,
    lockoutTime: pinLockoutTime,
    loginLockoutTime,
  } = useAuth();

  const [credentials, setCredentials] = useState({
    username: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [awaitingPasscode, setAwaitingPasscode] = useState(false);

  useEffect(() => {
    const savedUser = localStore.getItem("rememberedUser");
    if (savedUser) {
      setCredentials((prev) => ({ ...prev, username: savedUser }));
      setRemember(true);
    }

    if (isLoggedIn) {
      navigate("/home");
    }
  }, [navigate, isLoggedIn]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCredentials({ ...credentials, [e.target.name]: e.target.value });
  };

  const togglePasswordVisibility = () => {
    setShowPassword((prev) => !prev);
  };

  const handleLogin = async (passcode?: string) => {
    if (!credentials.username || !credentials.password) {
      return;
    }

    const outcome = await login(credentials.username, credentials.password, remember, passcode);
    if (outcome === "success") {
      navigate("/home");
    } else if (outcome === "second-factor") {
      setAwaitingPasscode(true);
    }
  };

  const cancelPasscode = () => {
    setAwaitingPasscode(false);
    setCredentials((prev) => ({ ...prev, password: "" }));
    clearError();
  };

  return {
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
  };
};
