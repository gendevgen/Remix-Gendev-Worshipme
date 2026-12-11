import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:pointer-events-none disabled:opacity-45 cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-violet-600 to-indigo-600 text-white border border-violet-400/40 hover:brightness-110 shadow-[0_0_14px_rgba(139,92,246,0.35)]',
        secondary:
          'bg-[#1C143D]/85 text-violet-100 hover:bg-[#261B52] border border-violet-400/25',
        outline:
          'border border-violet-400/25 bg-white/[0.03] hover:bg-violet-500/15 hover:border-violet-400/45 text-violet-100',
        ghost:
          'hover:bg-violet-500/15 text-violet-200/80 hover:text-white',
        destructive: 'bg-rose-600/90 text-white border border-rose-400/40 hover:bg-rose-500',
        cyan: 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white border border-sky-400/40 hover:brightness-110',
        live: 'bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 text-white border border-violet-300/55 hover:brightness-110 shadow-[0_0_20px_rgba(139,92,246,0.5)]',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 px-3 text-xs rounded-xl',
        lg: 'h-10 px-5 text-sm',
        icon: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';
