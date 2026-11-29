export const boardGameHost = {
  label: "Host a board game table",
  id: "volunteer-board-game-host",
};

export const livePrinting = {
  label: "Live 3D Printing",
  id: "volunteer-live-3d-printing",
};

export const expoSpeaker = {
  label: "Give an expo talk",
  id: "volunteer-expo-talk",
};

export interface VolunteerRole {
  id: string;
  label: string;
}

export const volunteerRoles: VolunteerRole[] = [
  boardGameHost,
  expoSpeaker,
  { label: "Setup", id: "volunteer-setup" },
  { label: "Take down", id: "volunteer-take-down" },
  { label: "Raffle desk", id: "volunteer-raffle-desk" },
  { label: "Popcorn machine", id: "volunteer-popcorn-machine" },
  {
    label: "TriForce Challenge (family friendly cosplay)",
    id: "volunteer-triforce-challenge",
  },
  { label: "D&D Dungeon Master", id: "volunteer-dnd-dungeon-master" },
  livePrinting,
];
