'use client'

import React from 'react'
import { InteractiveDailyVault } from './InteractiveDailyVault'
import type { VaultRewardInfo } from '@/lib/vault-service'

interface DailyVaultViewProps {
  onRewardClaimed?: (reward: VaultRewardInfo, streak: number) => void
  onClose?: () => void
  isModal?: boolean
  onOpeningChange?: (opening: boolean) => void
}

export function DailyVaultView({ onRewardClaimed, onClose, isModal = false, onOpeningChange }: DailyVaultViewProps) {
  return (
    <div className="w-full flex flex-col items-center justify-center">
      <InteractiveDailyVault
        onRewardClaimed={onRewardClaimed}
        variant="page"
        onOpeningChange={onOpeningChange}
      />
    </div>
  )
}
