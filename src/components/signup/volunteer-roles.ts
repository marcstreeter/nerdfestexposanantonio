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

const triForceChallenge = {
  label: "Tri-Force Challenge",
  id: "volunteer-triforce-challenge",
};

export function normalizeVolunteerRoleId(id: string) {
  return id === "volunteer-cosplay-challenge" ? triForceChallenge.id : id;
}

export const volunteerRoles: VolunteerRole[] = [
  boardGameHost,
  expoSpeaker,
  { label: "Setup", id: "volunteer-setup" },
  { label: "Take down", id: "volunteer-take-down" },
  { label: "Raffle desk", id: "volunteer-raffle-desk" },
  { label: "Popcorn machine", id: "volunteer-popcorn-machine" },
  triForceChallenge,
  { label: "D&D Dungeon Master", id: "volunteer-dnd-dungeon-master" },
  livePrinting,
];
