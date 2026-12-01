import type { ReactNode } from "react";
import styles from "./DateTimeRow.module.css";

/** Keeps related native date/time fields side by side, including narrow screens. */
export default function DateTimeRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
