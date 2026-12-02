import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg transition-[background-color,border-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-45 disabled:pointer-events-none cursor-pointer';

  const variants = {
    primary: 'bg-white text-[#000000] hover:bg-[#E5E5E5] border border-white',
    secondary: 'bg-[#1F1F1F] text-white hover:bg-[#272727] border border-[#313131]',
    danger: 'bg-[#1F1F1F] text-[#FCA5A5] hover:bg-[#272727] border border-[#7F1D1D]',
    ghost: 'bg-transparent text-[#9B9B9B] hover:text-white hover:bg-[#1F1F1F] border border-transparent',
  };

  const sizes = {
    md: 'py-2 px-3 button-sm',
    sm: 'py-1 px-2 button-xsm',
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
