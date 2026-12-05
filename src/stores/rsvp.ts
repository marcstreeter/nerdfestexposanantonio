import { createStore } from "zustand/vanilla";

export type RSVP = {
  NameFirst: string;
  NameLast: string;
  ContactPhone: string;
  ContactEmail: string;
  SignupNotifications: "" | "yes";
  Comment: string;
  Total: string;
  Interests: string[];
  InterestsOther: string;
  VolunteerOther: string;
  Network: string;
  NetworkOther: string;
};

export type StoreState = {
  rsvp: RSVP;
  hasVolunteerSignup: boolean;
};

export type StoreActions = {
  setRsvp: (nextRsvp: RSVP) => void;
  resetRsvp: () => void;
  markVolunteerSignup: () => void;
};

const initialState: RSVP = {
  NameFirst: "",
  NameLast: "",
  ContactPhone: "",
  ContactEmail: "",
  SignupNotifications: "",
  Comment: "",
  Total: "",
  Interests: [],
  InterestsOther: "",
  VolunteerOther: "",
  Network: "",
  NetworkOther: "",
};

export type Store = StoreState & StoreActions;
export const rsvpStore = createStore<Store>()((set) => ({
  rsvp: { ...initialState },
  hasVolunteerSignup: false,
  setRsvp: (rsvp) => set({ rsvp }),
  resetRsvp: () => set({ rsvp: { ...initialState } }),
  markVolunteerSignup: () => set({ hasVolunteerSignup: true }),
}));
