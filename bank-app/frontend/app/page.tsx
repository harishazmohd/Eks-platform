'use client';

import React from 'react';
import Link from 'next/link';
import {
  Wallet,
  ArrowRight,
  ShieldCheck,
  Zap,
  TrendingUp,
  CreditCard
} from 'lucide-react';
import BlurText from './components/reactbits/BlurText/BlurText';
import TrueFocus from './components/reactbits/TrueFocus/TrueFocus';
import CountUp from './components/reactbits/CountUp/CountUp';
import DecryptedText from './components/reactbits/DecryptedText/DecryptedText';
import Magnet from './components/reactbits/Magnet/Magnet';
import CursorGrid from './components/reactbits/CursorGrid/CursorGrid';
import ElectricBorder from './components/reactbits/ElectricBorder/ElectricBorder';
import StatusMark from './components/reactbits/StatusMark/StatusMark';
import styles from './page.module.css';

export default function Home() {
  return (
    <div className={styles.container}>
      <CursorGrid
        cellSize={44}
        color="#6366f1"
        gridColor="#1e293b"
        gridStyle="crosses"
        fillOpacity={0.14}
        gridOpacity={0.55}
        radius={220}
        clickPulse
        className={styles.gridBackground}
      >
        <header className={styles.header}>
          <div className={styles.logo}>
            <div className={styles.logoIcon}>
              <Wallet size={20} />
            </div>
            <span>NovaBank</span>
          </div>

          <nav className={styles.nav}>
            <Link href="#features" className={styles.navLink}>Features</Link>
            <Link href="#metrics" className={styles.navLink}>Transparency</Link>
            <Link href="#security" className={styles.navLink}>Security</Link>
          </nav>

          <div className={styles.authButtons}>
            <Link href="/login" className={styles.signInBtn}>Sign In</Link>
            <Magnet padding={28} magnetStrength={0.25} maxOffset={10}>
              <Link href="/register" className={styles.signUpBtn}>Open Account</Link>
            </Magnet>
          </div>
        </header>

        <main className={styles.main}>
          {/* Hero Section */}
          <section className={styles.hero}>
            <div className={styles.badgePill}>
              <StatusMark status="running" color="#818cf8" size={14} />
              <span>Next-Generation Banking Protocol</span>
            </div>

            <h1 className={styles.heroTitle}>
              <BlurText
                text="Banking, stripped of all complexity."
                animateBy="words"
                direction="bottom"
                effect="focus"
                trigger="load"
                delay={70}
                className={styles.heroBlurText}
              />
            </h1>

            <p className={styles.heroSubtitle}>
              A modern, minimalist financial platform built for speed. Zero hidden fees,
              instant peer-to-peer settlements, high-yield smart vaults, and complete security.
            </p>

            <div className={styles.heroActions}>
              <Magnet padding={40} magnetStrength={0.28} maxOffset={12}>
                <Link
                  href="/register"
                  className={styles.signUpBtn}
                  style={{ padding: '0.85rem 1.8rem', fontSize: '1rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <span>Get Started in 60s</span>
                  <ArrowRight size={18} />
                </Link>
              </Magnet>
              <Link
                href="/login"
                className={styles.signInBtn}
                style={{ padding: '0.85rem 1.6rem', fontSize: '1rem' }}
              >
                Explore Live Demo
              </Link>
            </div>
          </section>

          {/* Card Showcase */}
          <section className={styles.showcaseSection}>
            <div className={styles.showcaseWrapper}>
              <ElectricBorder color="#6366f1" glowColor="#38bdf8" borderRadius={24} speed={1.2}>
                <div className={styles.cardShowcase}>
                  <div className={styles.cardTop}>
                    <div className={styles.cardLogo}>
                      <Wallet size={18} color="#818cf8" />
                      <span>Nova Platinum</span>
                    </div>
                    <span className={styles.cardTier}>Contactless</span>
                  </div>

                  <div>
                    <div className={styles.cardChip} />
                    <div className={styles.cardNumber}>
                      <DecryptedText
                        text="4829 •••• •••• 9214"
                        animateOn="view"
                        sequential
                        speed={35}
                        revealDirection="start"
                      />
                    </div>
                  </div>

                  <div className={styles.cardBottom}>
                    <div>
                      <div className={styles.cardHolderLabel}>Cardholder</div>
                      <div className={styles.cardHolderName}>HARIS ARCH</div>
                    </div>
                    <div>
                      <div className={styles.cardHolderLabel}>Expires</div>
                      <div className={styles.cardHolderName}>08/29</div>
                    </div>
                  </div>
                </div>
              </ElectricBorder>

              <div className={styles.focusStrip}>
                <TrueFocus
                  sentence="Instant|Zero-Fee|Cryptographic|Settlements"
                  separator="|"
                  focusStyle="brackets"
                  borderColor="#6366f1"
                  highlightColor="rgba(99, 102, 241, 0.16)"
                  animationDuration={0.4}
                  pauseBetweenAnimations={1.6}
                />
              </div>
            </div>
          </section>

          {/* Metrics Grid */}
          <section id="metrics" className={styles.metricsGrid}>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>
                <CountUp to={4.2} decimals={1} prefix="$" suffix="B+" duration={1.8} />
              </div>
              <div className={styles.metricLabel}>Total Volume Processed</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>
                <CountUp to={99.99} decimals={2} suffix="%" duration={1.8} />
              </div>
              <div className={styles.metricLabel}>Infrastructure Uptime</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>
                <CountUp to={0} decimals={2} suffix="%" duration={1.2} />
              </div>
              <div className={styles.metricLabel}>Hidden Maintenance Fees</div>
            </div>
            <div className={styles.metricItem}>
              <div className={styles.metricValue}>
                <CountUp to={42} prefix="< " suffix="ms" duration={1.5} />
              </div>
              <div className={styles.metricLabel}>Instant Settlement Time</div>
            </div>
          </section>

          {/* Features Grid */}
          <section id="features">
            <h2 className={styles.featuresTitle}>Crafted for modern personal finance</h2>
            <p className={styles.featuresDesc}>
              Every detail is designed with intention. Experience seamless control over your wealth.
            </p>

            <div className={styles.featuresGrid}>
              <div className={styles.featureCard}>
                <div className={styles.featureIconWrapper}>
                  <Zap size={22} />
                </div>
                <h3 className={styles.featureTitle}>Instant Global Rails</h3>
                <p className={styles.featureText}>
                  Transfer money to anyone in real-time with zero friction, zero delays, and instant confirmation receipts.
                </p>
              </div>

              <div className={styles.featureCard}>
                <div className={styles.featureIconWrapper} style={{ color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                  <TrendingUp size={22} />
                </div>
                <h3 className={styles.featureTitle}>High-Yield Vaults</h3>
                <p className={styles.featureText}>
                  Set up automated goal-based savings vaults with progress trackers and real-time interest compounding.
                </p>
              </div>

              <div className={styles.featureCard}>
                <div className={styles.featureIconWrapper} style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.3)' }}>
                  <CreditCard size={22} />
                </div>
                <h3 className={styles.featureTitle}>Virtual & Titanium Cards</h3>
                <p className={styles.featureText}>
                  Generate virtual cards on demand, lock or freeze cards instantly from your dashboard, and manage limits.
                </p>
              </div>

              <div id="security" className={styles.featureCard}>
                <div className={styles.featureIconWrapper} style={{ color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.3)' }}>
                  <ShieldCheck size={22} />
                </div>
                <h3 className={styles.featureTitle}>Bank-Grade Encryption</h3>
                <p className={styles.featureText}>
                  State-of-the-art 256-bit AES encryption, granular session tokens, and automated fraud prevention heuristics.
                </p>
              </div>
            </div>
          </section>
        </main>

        <footer className={styles.footer}>
          <p>© 2026 NovaBank Technologies Inc. All rights reserved. Built with minimalist precision.</p>
        </footer>
      </CursorGrid>
    </div>
  );
}
