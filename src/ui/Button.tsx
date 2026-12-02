import type { AnchorHTMLAttributes, ComponentProps, ReactNode } from 'react';

type Variant = 'primary' | 'quiet';

const base =
  'inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl px-5 py-3 text-base font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-50';
const variants: Record<Variant, string> = {
  primary: 'bg-fire text-night active:opacity-80',
  quiet: 'border border-bone/40 text-bone active:bg-white/10',
};

export function Button({
  variant = 'primary',
  className = '',
  ...rest
}: ComponentProps<'button'> & { variant?: Variant; children: ReactNode }) {
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}

/** A link styled as a button, for navigation. */
export function ButtonLink({
  variant = 'primary',
  className = '',
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; children: ReactNode }) {
  return <a className={`${base} ${variants[variant]} ${className}`} {...rest} />;
}
