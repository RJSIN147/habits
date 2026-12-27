import { NativeModule, requireNativeModule } from 'expo';

import type {
  AppUsage,
  BlockMode,
  BlockerState,
  DayRecord,
  FinishedSession,
  InstalledApp,
  PermissionKind,
  Schedule,
  SessionOptions,
} from './HabitsBlocker.types';

type Events = { onSessionChange: () => void };

declare class HabitsBlockerModule extends NativeModule<Events> {
  getPermissions(): Record<PermissionKind, boolean>;
  openPermission(kind: PermissionKind): void;
  getState(): string;
  getHistory(): string;
  startSession(options: SessionOptions): Promise<void>;
  endSession(): Promise<void>;
  /** Opens Android's "add to home screen" dialog. False if the home screen does not support it. */
  addWidget(): Promise<boolean>;
  startBreak(): Promise<void>;
  endBreak(): Promise<void>;
  /** Adds sessions from the server, as JSON, skipping any this phone already has. */
  importSessions(account: string, sessions: string): Promise<void>;
  setAccount(id: string | null): Promise<void>;
  /** Removes a deleted account's sessions from this phone. */
  deleteSessions(account: string): Promise<void>;
  /** Whether pausing these apps would earn XP: one of them must have an hour of use in the past week. */
  earnsXp(mode: BlockMode, packages: string[]): Promise<boolean>;
  saveSchedule(schedule: Omit<Schedule, 'id'> & { id?: string }): Promise<string>;
  deleteSchedule(id: string): Promise<void>;
  setGoal(minutes: number): Promise<void>;
  setGoalExcluded(packages: string[]): Promise<void>;
  setReminders(on: boolean): Promise<void>;
  setNudge(minutes: number): Promise<void>;
  saveLimits(packages: string[], opensPerDay: number, minutesPerOpen: number, dailyMinutes: number): Promise<void>;
  deleteLimit(packageName: string): Promise<void>;
  getDays(): Promise<string>;
  getInstalledApps(): Promise<InstalledApp[]>;
  getUsage(from: number, to: number): Promise<AppUsage[]>;
}

const native = requireNativeModule<HabitsBlockerModule>('HabitsBlocker');

export const blocker = native;
export const getBlockerState = (): BlockerState => JSON.parse(native.getState());
export const getDays = async (): Promise<DayRecord[]> => JSON.parse(await native.getDays());
export const getSessionHistory = (): FinishedSession[] => JSON.parse(native.getHistory());
