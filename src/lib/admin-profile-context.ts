import { createContext, useContext, type Dispatch, type SetStateAction } from "react";

export type AdminProfile = {
  full_name: string | null;
  avatar_url: string | null;
  login: string | null;
};

type AdminProfileContextValue = {
  profile: AdminProfile | null;
  setProfile: Dispatch<SetStateAction<AdminProfile | null>>;
};

export const AdminProfileContext = createContext<AdminProfileContextValue>({
  profile: null,
  setProfile: () => undefined,
});

export function useAdminProfile() {
  return useContext(AdminProfileContext);
}
