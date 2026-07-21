import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { listRetainedPhotoUris, recoverInterruptedScans } from '@/src/db/inventoryRepository';
import { migrateDatabase } from '@/src/db/schema';
import { cleanupOrphanedPhotos } from '@/src/services/photoStore';
import { colors } from '@/src/ui/theme';

function Bootstrap() {
  const db = useSQLiteContext();
  useEffect(() => {
    void (async () => {
      await recoverInterruptedScans(db);
      const retained = await listRetainedPhotoUris(db);
      cleanupOrphanedPhotos(retained);
    })().catch(() => {
      // Startup recovery is retried on the next launch; screens remain usable.
    });
  }, [db]);
  return null;
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="myfridge.db" onInit={migrateDatabase}>
      <Bootstrap />
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.ink,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: '나만의 냉장고' }} />
        <Stack.Screen name="scan" options={{ title: '냉장고 스캔', presentation: 'modal' }} />
        <Stack.Screen name="review/[scanId]" options={{ title: '변경 검토' }} />
        <Stack.Screen name="setup" options={{ title: '분석 서버 연결' }} />
      </Stack>
    </SQLiteProvider>
  );
}

