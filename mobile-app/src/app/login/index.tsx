import React, { useCallback, useRef, useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth";
import { API_BASE, ApiError } from "../../lib/api";
import { DEMO_ACCOUNTS } from "../../lib/rbac";
import { useTheme } from "../../theme/ThemeProvider";
import { Button, Field, Notice, Panel, PanelHeader } from "../../components/ui";
import { TracewellMark } from "../../components/brand";
import { KeyboardAwareScreen } from "../../components/KeyboardAwareScreen";
import { metrics, mono, sans } from "../../theme/tokens";

/**
 * Sign in, matching the web page: six demo account chips fill both the email and
 * the password, so a visitor only has to pick a role.
 *
 * The demo list is collapsed by default. It is tall enough to push the password
 * field and the Sign in button off screen once the keyboard opens, so it starts
 * folded and closes itself as soon as a role is chosen.
 */
export default function LoginScreen() {
  const { colors } = useTheme();
  const { signIn } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("collector@hospital-a.demo");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const submit = useCallback(async () => {
    if (busy) return;
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? "Enter a valid email address."
          : err instanceof Error
            ? err.message
            : "Sign in failed"
      );
    } finally {
      setBusy(false);
    }
  }, [busy, email, password, signIn, router]);

  const selectedAccount = DEMO_ACCOUNTS.find(
    (acc) => acc.email === email.trim().toLowerCase()
  );

  return (
    <KeyboardAwareScreen contentContainerStyle={{ justifyContent: "center", gap: metrics.space4 }}>
      <View style={{ alignItems: "flex-start", gap: metrics.space3, paddingTop: metrics.space6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: metrics.space2 }}>
          <TracewellMark size={44} />
          <View>
            <Text style={{ ...mono(800), fontSize: 18, color: colors.ink, letterSpacing: -0.4 }}>
              TRACEWELL
            </Text>
            <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>
              Digital Evidence Twin
            </Text>
          </View>
        </View>
        <Text style={{ ...mono(800), fontSize: 26, color: colors.ink, letterSpacing: -0.6, lineHeight: 32 }}>
          Sign in to the custody console
        </Text>
        <Text style={{ ...sans(), fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          Each role sees only what its organisation may handle. Permissions are
          enforced by the server on every request.
        </Text>
      </View>

      <Panel>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: demoOpen }}
          accessibilityLabel={
            demoOpen ? "Hide demo accounts" : "Show demo accounts"
          }
          onPress={() => setDemoOpen((open) => !open)}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: metrics.space2,
            borderBottomWidth: demoOpen ? metrics.borderBar : 0,
            borderBottomColor: colors.inkRule,
            backgroundColor: pressed ? colors.paper : colors.paper2,
            paddingHorizontal: metrics.space4,
            paddingVertical: metrics.space3,
            minHeight: metrics.touch,
          })}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ ...mono(700), fontSize: 13, color: colors.ink }}>
              Demo accounts
            </Text>
            <Text style={{ ...mono(400), fontSize: 11, color: colors.muted }}>
              {demoOpen
                ? "Tap a role to fill its email and password"
                : selectedAccount
                  ? `${selectedAccount.role} · ${selectedAccount.org}`
                  : "Tap to pick a role"}
            </Text>
          </View>
          <Ionicons
            name={demoOpen ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.muted}
          />
        </Pressable>

        {demoOpen ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", padding: metrics.space3, gap: metrics.space2 }}>
            {DEMO_ACCOUNTS.map((acc) => {
              const selected = email.trim().toLowerCase() === acc.email;
              return (
                <Pressable
                  key={acc.email}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${acc.role}, ${acc.org}. Fills ${acc.email} and its password`}
                  onPress={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                    setError(null);
                    setDemoOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexBasis: "47%",
                    flexGrow: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: metrics.space2,
                    minHeight: 52,
                    paddingHorizontal: metrics.space3,
                    paddingVertical: metrics.space2,
                    borderWidth: metrics.borderBar,
                    borderColor: selected ? colors.accent : colors.rule,
                    backgroundColor: selected ? colors.accent : pressed ? colors.paper2 : colors.paper3,
                  })}
                >
                  <Ionicons name={acc.icon} size={18} color={selected ? colors.accentInk : colors.accent} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      numberOfLines={1}
                      style={{ ...mono(700), fontSize: 11, color: selected ? colors.accentInk : colors.ink }}
                    >
                      {acc.role}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ ...mono(400), fontSize: 10, color: selected ? colors.accentInk : colors.muted }}
                    >
                      {acc.org}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Panel>

      <Panel>
        <PanelHeader title="Operator sign in" />
        <View style={{ padding: metrics.space4, gap: metrics.space3 }}>
          {error ? <Notice tone="danger" title={error} /> : null}

          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@organisation.demo"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <PasswordField
            inputRef={passwordRef}
            value={password}
            onChangeText={setPassword}
            onSubmit={() => void submit()}
          />

          <Button
            label={busy ? "Signing in…" : "Sign in"}
            onPress={() => void submit()}
            loading={busy}
            icon="log-in-outline"
          />
        </View>
      </Panel>

      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(`${API_BASE}/verify`)}
        style={{ alignSelf: "center", padding: metrics.space2 }}
      >
        <Text style={{ ...mono(500), fontSize: 12, color: colors.accent, textDecorationLine: "underline" }}>
          Public verification, no sign in needed
        </Text>
      </Pressable>
    </KeyboardAwareScreen>
  );
}

/** The shared Field, with a ref so the demo chips can move focus to it. */
function PasswordField({
  inputRef,
  value,
  onChangeText,
  onSubmit,
}: {
  inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  value: string;
  onChangeText: (v: string) => void;
  onSubmit: () => void;
}) {
  const { colors } = useTheme();
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ ...mono(500), fontSize: 11, color: colors.ink2 }}>Password</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderWidth: metrics.borderBar,
          borderColor: colors.inkRule,
          backgroundColor: colors.paper3,
        }}
      >
        <TextInput
          ref={inputRef}
          accessibilityLabel="Password"
          value={value}
          onChangeText={onChangeText}
          placeholder="Your password"
          placeholderTextColor={colors.muted}
          secureTextEntry={!revealed}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          style={{
            flex: 1,
            minHeight: metrics.touch,
            paddingHorizontal: metrics.space3,
            ...mono(400),
            fontSize: 13,
            color: colors.ink,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={revealed ? "Hide password" : "Show password"}
          onPress={() => setRevealed((r) => !r)}
          style={{ width: metrics.touch, height: metrics.touch, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name={revealed ? "eye-off-outline" : "eye-outline"} size={18} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}
