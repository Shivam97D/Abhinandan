-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionToken" TEXT;

-- CreateTable
CREATE TABLE "ShopSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "shopName" TEXT NOT NULL DEFAULT 'Abhinandan Tea & Snacks Centre',
    "location" TEXT NOT NULL DEFAULT 'Pune, Maharashtra',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "gstNumber" TEXT NOT NULL DEFAULT '',
    "fssaiNumber" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "upiId" TEXT NOT NULL DEFAULT '',
    "upiMerchantName" TEXT NOT NULL DEFAULT 'Abhinandan Tea & Snacks',
    "teaPricePerCup" DOUBLE PRECISION NOT NULL DEFAULT 12,
    "morningStart" TEXT NOT NULL DEFAULT '07:00',
    "morningEnd" TEXT NOT NULL DEFAULT '14:00',
    "eveningStart" TEXT NOT NULL DEFAULT '14:00',
    "eveningEnd" TEXT NOT NULL DEFAULT '22:00',
    "tokenResetTime" TEXT NOT NULL DEFAULT '07:00',
    "smsOnTokenReady" BOOLEAN NOT NULL DEFAULT true,
    "dailyReportWhatsapp" BOOLEAN NOT NULL DEFAULT false,
    "manualUpiConfirm" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSettings_pkey" PRIMARY KEY ("id")
);

