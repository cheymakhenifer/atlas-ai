import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary';
}

/** Bouton du design system (`.btn` / `.btn-primary`). */
export function Button({ variant = 'default', className, type = 'button', ...props }: ButtonProps) {
  const classes = ['btn', variant === 'primary' ? 'btn-primary' : null, className]
    .filter(Boolean)
    .join(' ');

  return <button type={type} className={classes} {...props} />;
}
