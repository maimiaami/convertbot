// Define global route prefixes as a constant object
export const AppPrefix = {
  ChatBot: "convertbot",
  CSV2Spring: "csv2spring",
} as const;

// Example union type and object for status
export const SessionStatus = {
  Idle: "IDLE",
  Generating: "GENERATING",
  Complete: "COMPLETE",
  Error: "ERROR",
} as const;

export type SessionStatus = typeof SessionStatus[keyof typeof SessionStatus];