import { createContext, useContext } from "react";

export const SchoolContext = createContext({});
export const useSchool = () => useContext(SchoolContext);
