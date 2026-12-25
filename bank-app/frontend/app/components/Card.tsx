import React from 'react';
import styles from './Card.module.css';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}

export function Card({
  children,
  className = '',
  interactive = false,
  ...props
}: CardProps) {
  const interactiveClass = interactive ? styles.interactive : '';

  return (
    <div
      className={`${styles.card} ${interactiveClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
