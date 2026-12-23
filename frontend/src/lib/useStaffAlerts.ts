"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  getNotificationPermission,
  isAudioUnlocked,
  registerAudioUnlockListener,
  subscribeAudioUnlocked,
  subscribeNotificationPermission,
  type NotificationPermState,
} from "./alerts";

const getServerAudioSnapshot = () => false;
const getServerPermissionSnapshot = (): NotificationPermState => "default";

export function useStaffAlerts() {
  const audioReady = useSyncExternalStore(subscribeAudioUnlocked, isAudioUnlocked, getServerAudioSnapshot);
  const notifPerm = useSyncExternalStore(subscribeNotificationPermission, getNotificationPermission, getServerPermissionSnapshot);

  useEffect(registerAudioUnlockListener, []);

  return { audioReady, notifPerm };
}
