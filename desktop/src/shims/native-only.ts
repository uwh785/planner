// React Native internals that libraries reach only on their native code paths.
export default function nativeOnly<T>(value: T): T {
  return value;
}
