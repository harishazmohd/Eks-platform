'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import {
  LogOut,
  Wallet,
  PlusCircle,
  X
} from 'lucide-react';
import LineSidebar from './reactbits/LineSidebar/LineSidebar';
import Magnet from './reactbits/Magnet/Magnet';
import StatusMark from './reactbits/StatusMark/StatusMark';
import styles from './Sidebar.module.css';

interface SidebarProps {
  onOpenDeposit?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ onOpenDeposit, mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout, user } = useAuth();

  const navItems = [
    { name: 'Dashboard', path: '/dashboard' },
    { name: 'Transfer & Pay', path: '/transfer' },
    { name: 'Cards & Vaults', path: '/cards' },
    { name: 'Analytics', path: '/analytics' },
    { name: 'History', path: '/history' },
    { name: 'Loans & Credit', path: '/loans' },
  ];

  const activeIndex = navItems.findIndex((item) => pathname === item.path);

  return (
    <aside className={`${styles.sidebar} ${mobileOpen ? styles.mobileOpen : ''}`}>
      <div className={styles.header}>
        <Link href="/dashboard" className={styles.logo} onClick={onCloseMobile}>
          <div className={styles.logoIconWrapper}>
            <Wallet size={20} />
          </div>
          <span className={styles.logoText}>NovaBank</span>
          <span className={styles.badge}>Pro</span>
        </Link>
        {onCloseMobile && (
          <button className={styles.mobileClose} onClick={onCloseMobile} aria-label="Close menu">
            <X size={20} />
          </button>
        )}
      </div>

      <nav className={styles.nav} aria-label="Main Navigation">
        <span className={styles.navCategory}>Navigation</span>
        <div className={styles.lineSidebarHost}>
          <LineSidebar
            key={pathname}
            items={navItems.map((i) => i.name)}
            defaultActive={activeIndex >= 0 ? activeIndex : null}
            accentColor="#ffffff"
            textColor="#737373"
            markerColor="#333333"
            showIndex
            showMarker
            markerLength={20}
            markerGap={8}
            tickScale={0.45}
            fontSize={0.9}
            itemGap={14}
            maxShift={8}
            proximityRadius={72}
            onItemClick={(idx) => {
              const target = navItems[idx];
              if (target) {
                if (onCloseMobile) onCloseMobile();
                router.push(target.path);
              }
            }}
          />
        </div>
      </nav>

      {onOpenDeposit && (
        <div className={styles.depositAction}>
          <Magnet padding={24} magnetStrength={0.2} maxOffset={8}>
            <button
              onClick={() => {
                if (onCloseMobile) onCloseMobile();
                onOpenDeposit();
              }}
              className={styles.quickDepositBtn}
            >
              <PlusCircle size={16} />
              <span>Quick Deposit Funds</span>
            </button>
          </Magnet>
        </div>
      )}

      <div className={styles.footer}>
        <div className={styles.userInfo}>
          <div className={styles.avatar}>
            {user?.name ? user.name.charAt(0).toUpperCase() : (user?.email?.charAt(0).toUpperCase() || 'U')}
          </div>
          <div className={styles.userDetails}>
            <span className={styles.userName}>{user?.name || user?.email?.split('@')[0] || 'User'}</span>
            <span className={styles.userStatus}>
              <StatusMark status="done" doneColor="#ffffff" size={11} />
              Active Member
            </span>
          </div>
        </div>
        <button onClick={logout} className={styles.logoutBtn} title="Sign out" aria-label="Sign out">
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
}
