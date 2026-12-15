import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  clampMeter,
  createInitialSiteVisuals,
  DEFAULT_CONTRACT,
  extractFirstName,
  getDefaultAppearance,
  getInitialMeters,
  pickAvailableCrewRole,
} from '../game/engine';
import { getSpawnPosition } from '../game/thirdPerson';
import type { ChoiceTag, CrewRoleId, RoomDoc, RoomPlayer, WorkerAppearance } from '../game/types';
import { db, handleFirestoreError, OperationType } from './client';

export function sanitizeDisplayName(
  raw: string | null | undefined,
  email?: string | null
): string {
  const first = extractFirstName(raw, email);
  if (!first) return 'Crew';
  return first.slice(0, 40);
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
}

export function generateRoomCode(): string {
  const digits = Math.floor(100 + Math.random() * 900);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = letters[Math.floor(Math.random() * letters.length)];
  const c2 = letters[Math.floor(Math.random() * letters.length)];
  return `${c1}${c2}-${digits}`;
}

export async function createMultiplayerRoom(
  uid: string,
  rawName: string | null,
  email?: string | null,
  preferredRole: CrewRoleId = 'maya',
  appearance?: WorkerAppearance
): Promise<string> {
  const roomCode = generateRoomCode();
  const roomPath = `rooms/${roomCode}`;
  const playerPath = `rooms/${roomCode}/players/${uid}`;
  const displayName = sanitizeDisplayName(rawName, email);
  const spawn = getSpawnPosition(false);

  const initialMeters = getInitialMeters(DEFAULT_CONTRACT);
  const initialVisuals = createInitialSiteVisuals();

  try {
    await setDoc(doc(db, 'rooms', roomCode), {
      roomCode,
      hostId: uid,
      phase: 'playing',
      worldStage: 'prep',
      stepIndex: 0,
      memberIds: [uid],
      contract: { ...DEFAULT_CONTRACT },
      meters: initialMeters,
      siteVisuals: initialVisuals,
      lastReaction: null,
      lastChoiceTag: null,
      endingId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }

  try {
    await setDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      uid,
      displayName,
      crewRoleId: preferredRole,
      appearance: appearance ?? getDefaultAppearance(preferredRole),
      x: spawn.x,
      z: spawn.z,
      yaw: spawn.yaw,
      selectedVote: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, playerPath);
  }

  return roomCode;
}

export async function joinMultiplayerRoom(
  rawCode: string,
  uid: string,
  rawName: string | null,
  email?: string | null,
  appearance?: WorkerAppearance
): Promise<string> {
  const roomCode = normalizeRoomCode(rawCode);
  if (roomCode.length < 4) {
    throw new Error('Enter a valid room code (4-12 characters).');
  }

  const roomRef = doc(db, 'rooms', roomCode);
  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${roomCode}`);
  }

  if (!snap.exists()) {
    throw new Error(`Room ${roomCode} was not found.`);
  }

  const data = snap.data() as RoomDoc;
  const alreadyMember = Array.isArray(data.memberIds) && data.memberIds.includes(uid);
  if (!alreadyMember && data.memberIds.length >= 4) {
    throw new Error(`Room ${roomCode} is full (4/4 crew).`);
  }

  if (!alreadyMember) {
    try {
      await updateDoc(roomRef, {
        memberIds: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomCode}`);
    }
  }

  // Pick an open crew story identity among existing players
  let takenRoles: CrewRoleId[] = [];
  try {
    const playersSnap = await getDocs(
      query(collection(db, 'rooms', roomCode, 'players'), limit(4))
    );
    takenRoles = playersSnap.docs
      .filter((d) => d.id !== uid)
      .map((d) => (d.data() as RoomPlayer).crewRoleId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `rooms/${roomCode}/players`);
  }

  const assignedRole = pickAvailableCrewRole(takenRoles);
  const spawn = getSpawnPosition(false);
  const offset = takenRoles.length * 0.9;

  try {
    await setDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      uid,
      displayName: sanitizeDisplayName(rawName, email),
      crewRoleId: assignedRole,
      appearance: appearance ?? getDefaultAppearance(assignedRole),
      x: Math.max(-22, Math.min(22, spawn.x + offset)),
      z: spawn.z,
      yaw: spawn.yaw,
      selectedVote: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomCode}/players/${uid}`);
  }

  return roomCode;
}

export function subscribeToRoom(
  roomCode: string,
  onData: (room: RoomDoc | null) => void,
  onErr: (err: Error) => void
) {
  const roomPath = `rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rooms', roomCode),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as RoomDoc) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, roomPath);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export function subscribeToRoomPlayers(
  roomCode: string,
  onData: (players: RoomPlayer[]) => void,
  onErr: (err: Error) => void
) {
  const playersPath = `rooms/${roomCode}/players`;
  const q = query(collection(db, 'rooms', roomCode, 'players'), limit(4));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as RoomPlayer);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, playersPath);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export async function syncPlayerTransform(
  roomCode: string,
  uid: string,
  pos: { x: number; z: number; yaw: number }
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      x: Number(Math.max(-24, Math.min(24, pos.x)).toFixed(2)),
      z: Number(Math.max(-24, Math.min(24, pos.z)).toFixed(2)),
      yaw: Number(Math.max(-6.3, Math.min(6.3, pos.yaw)).toFixed(2)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPlayerRole(
  roomCode: string,
  uid: string,
  crewRoleId: CrewRoleId
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      crewRoleId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPlayerAppearance(
  roomCode: string,
  uid: string,
  crewRoleId: CrewRoleId,
  appearance: WorkerAppearance
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      crewRoleId,
      appearance,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPlayerVote(
  roomCode: string,
  uid: string,
  selectedVote: ChoiceTag | null
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      selectedVote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearPlayerVote(roomCode: string, uid: string): Promise<void> {
  await syncPlayerVote(roomCode, uid, null);
}

export async function updateSharedRoomState(
  roomCode: string,
  patch: Partial<
    Pick<
      RoomDoc,
      | 'phase'
      | 'worldStage'
      | 'stepIndex'
      | 'contract'
      | 'meters'
      | 'siteVisuals'
      | 'lastReaction'
      | 'lastChoiceTag'
      | 'endingId'
    >
  >
): Promise<void> {
  const sanitized: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.phase !== undefined) sanitized.phase = patch.phase;
  if (patch.worldStage !== undefined) sanitized.worldStage = patch.worldStage;
  if (patch.stepIndex !== undefined) {
    sanitized.stepIndex = Math.max(0, Math.min(4, Math.round(patch.stepIndex)));
  }
  if (patch.contract !== undefined) sanitized.contract = patch.contract;
  if (patch.meters !== undefined) {
    sanitized.meters = {
      inclusion: clampMeter(patch.meters.inclusion),
      trust: clampMeter(patch.meters.trust),
      completion: clampMeter(patch.meters.completion),
    };
  }
  if (patch.siteVisuals !== undefined) sanitized.siteVisuals = patch.siteVisuals;
  if (patch.lastReaction !== undefined) {
    sanitized.lastReaction =
      patch.lastReaction === null ? null : patch.lastReaction.slice(0, 240);
  }
  if (patch.lastChoiceTag !== undefined) sanitized.lastChoiceTag = patch.lastChoiceTag;
  if (patch.endingId !== undefined) sanitized.endingId = patch.endingId;

  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function batchResetPlayersForNewRound(
  roomCode: string,
  uids: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    uids.forEach((uid) => {
      batch.update(doc(db, 'rooms', roomCode, 'players', uid), {
        selectedVote: null,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomCode}/players`);
  }
}
