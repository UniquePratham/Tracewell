import "react-native-gesture-handler";
import { registerRootComponent } from "expo";
import { ExpoRoot } from "expo-router";

// expo-router needs the app directory registered as the root component.
const ctx = (require as unknown as { context: (p: string) => unknown }).context(
  "./src/app"
);
registerRootComponent(() => <ExpoRoot context={ctx as never} />);
