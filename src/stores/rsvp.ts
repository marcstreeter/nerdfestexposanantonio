import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";
import { normalizeVolunteerRoleId } from "@components/signup/volunteer-roles";

export type RSVP = {
  NameFirst: string;
  NameLast: string;
  ContactPhone: string;
  ContactEmail: string;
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
  hasAttendeeSignup: boolean;
  hasVolunteerSignup: boolean;
};

export type StoreActions = {
  setRsvp: (nextRsvp: RSVP) => void;
  resetRsvp: () => void;
  markAttendeeSignup: () => void;
  markVolunteerSignup: () => void;
};

const initialState: RSVP = {
  NameFirst: "",
  NameLast: "",
  ContactPhone: "",
  ContactEmail: "",
  Comment: "",
  Total: "",
  Interests: [],
  InterestsOther: "",
  VolunteerOther: "",
  Network: "",
  NetworkOther: "",
};

export type Store = StoreState & StoreActions;
export const rsvpStore = createStore<Store>()(
  persist(
    (set) => ({
      rsvp: { ...initialState },
      hasAttendeeSignup: false,
      hasVolunteerSignup: false,
      setRsvp: (rsvp) => set({ rsvp }),
      resetRsvp: () => set({ rsvp: { ...initialState } }),
      markAttendeeSignup: () => set({ hasAttendeeSignup: true }),
      markVolunteerSignup: () => set({ hasVolunteerSignup: true }),
    }),
    {
      name: "rsvp-storage",
      version: 2,
      partialize: ({ rsvp, hasAttendeeSignup, hasVolunteerSignup }) => ({
        rsvp,
        hasAttendeeSignup,
        hasVolunteerSignup,
      }),
      migrate: (stored) => {
        const legacy = stored as
          | {
              rsvp?: Partial<RSVP>;
              sent?: { rsvp?: Partial<RSVP> }[];
              hasAttendeeSignup?: boolean;
              hasVolunteerSignup?: boolean;
            }
          | undefined;
        const rsvp = { ...initialState };
        for (const key of Object.keys(initialState) as (keyof RSVP)[]) {
          Object.assign(rsvp, {
            [key]: legacy?.rsvp?.[key] ?? initialState[key],
          });
        }
        rsvp.Interests = [
          ...new Set(rsvp.Interests.map(normalizeVolunteerRoleId)),
        ];
        const sent = Array.isArray(legacy?.sent) ? legacy.sent : [];
        return {
          rsvp,
          hasAttendeeSignup:
            legacy?.hasAttendeeSignup === true || sent.length > 0,
          hasVolunteerSignup:
            legacy?.hasVolunteerSignup === true ||
            sent.some(({ rsvp }) =>
              rsvp?.Interests?.some((interest) =>
                interest.startsWith("volunteer-"),
              ),
            ),
        };
      },
    },
  ),
);
