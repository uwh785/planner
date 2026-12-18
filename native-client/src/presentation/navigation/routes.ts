import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** The bottom tabs, as on the web app's mobile bar . */
export type TabParamList = {
  Panel: undefined;
  Tasks: undefined;
  Schedule: undefined;
  Calendar: undefined;
  Notes: undefined;
  Config: undefined;
};

/**
 * Every screen of the signed-in app and what it needs to open. The tabs are
 * one screen of the stack; the others sit above them. Signed-out screens
 * (sign in, create account) are not routes: SessionGate shows them.
 */
export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  /** A task as on the web: ring card, timer actions, subtasks. */
  TaskDetail: { taskId: string };
  TaskEdit: { taskId: string };
  /** List management: create, then open one to rename, recolor or delete. */
  Lists: undefined;
  ListEdit: { listId: string };
  /** A weekly class: edit `classId`, or add one on `day` (0 = Sunday). */
  ClassEdit: { classId?: string; day?: number };
  /** An event: edit `eventId`, or add one on `date` (local midnight, ms). */
  EventEdit: { eventId?: string; date?: number };
  /** A note page: its title and text, autosaved. */
  NoteEdit: { noteId: string };
};

export type ScreenProps<Name extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, Name>;

export type TabScreenProps<Name extends keyof TabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<TabParamList, Name>,
    NativeStackScreenProps<RootStackParamList>
  >;
