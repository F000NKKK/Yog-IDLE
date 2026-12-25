import { errorText, invokeCommand, openFile, reportError } from "substrate-platform-ui";
import { yog } from "../host.generated";

export interface LocalConfig {
  loaderSdk: string;
  java: Record<string, string>;
  launchEnv: string[];
}

export type LocalOverride =
  | { kind: "loader"; expected: string; value: string }
  | { kind: "jdk"; major: number; expected: string; value: string }
  | { kind: "launchEnv"; expected: string[]; value: string[] };

export const localConfig = {
  read: () => invokeCommand<LocalConfig>(yog.app.localConfigRead),
  set: (change: LocalOverride) => invokeCommand<LocalConfig>(yog.app.localConfigSet, { change }),
};

/** The backend initializes and admits the specific file before the editor reads it. */
export async function openLocalConfiguration(): Promise<void> {
  try {
    const path = await invokeCommand<string>(yog.app.localConfigOpen);
    openFile({ path, name: "local.toml" });
  } catch (error) {
    reportError(errorText(error));
  }
}
