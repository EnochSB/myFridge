import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'myfridge.demo.api-token';

export async function getApiToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveApiToken(token: string) {
  const normalized = token.trim();
  if (!normalized) throw new Error('토큰을 입력해 주세요.');
  await SecureStore.setItemAsync(TOKEN_KEY, normalized, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function clearApiToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

