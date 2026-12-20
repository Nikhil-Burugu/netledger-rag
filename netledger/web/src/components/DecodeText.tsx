// Text that "decodes" into place: its letters and digits scramble for a moment, then settle
// left to right. Used for addresses and figures that just arrived.
// With Windows "reduce motion" on, the text simply appears.
import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { duration, stagger } from "../styles/motion";

type Props = {
  text: string;
  delay?: number; // seconds to wait before decoding
  digitsOnly?: boolean; // scramble only the digits, so words stay readable
  className?: string;
};

const DIGITS = "0123456789";
const LETTERS = "abcdefghjkmnpqrstuvwxyz";

function randomLike(char: string, digitsOnly: boolean) {
  if (DIGITS.includes(char)) return DIGITS[Math.floor(Math.random() * 10)];
  const lower = char.toLowerCase();
  if (digitsOnly || !LETTERS.includes(lower)) return char; // dots, slashes and colons stay put
  const pick = LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return char === lower ? pick : pick.toUpperCase();
}

export function DecodeText({ text, delay = 0, digitsOnly = false, className = "" }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.textContent = text;
    if (reduce) return;

    const chars = [...text];
    const total = duration.decode * 1000;
    const gap = stagger.decodeChar * 1000;
    const start = performance.now() + delay * 1000;
    let lastSwap = -Infinity;

    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = now - start;
      if (elapsed >= total) {
        el.textContent = text;
        return;
      }
      if (now - lastSwap >= 30) {
        lastSwap = now;
        el.textContent = chars
          .map((char, i) => (elapsed >= total - (chars.length - 1 - i) * gap ? char : randomLike(char, digitsOnly)))
          .join("");
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [text, delay, digitsOnly, reduce]);

  return (
    <span className={className}>
      <span ref={ref} aria-hidden="true">{text}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
