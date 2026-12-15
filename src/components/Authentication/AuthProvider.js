import { useEffect, useState, createContext } from "react";
import { useHistory } from "react-router-dom"
import { auth } from "../../utils/firebase";
import { ensureUserDoc } from "../../services/users";

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState();
  const history = useHistory();

  useEffect(() => {
    return auth.onAuthStateChanged((user) => {
      setUser(user);
      // Copies an older profile to users/{uid} the first time; never edits the old one.
      if (user) ensureUserDoc(user).catch((error) => console.error("Error checking user profile: ", error));
    });
  }, []);

  const logout = () => {
      auth.signOut().then(() => {
          setUser(null)
          console.log(history)
          history.push("/login")
      })
  }

  return (
    <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>
  );
};
