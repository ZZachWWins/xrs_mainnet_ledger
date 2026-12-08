# Sideload Xeris App onto Ledger Stax

This guide walks you through building and installing the Xeris app on your
Ledger device before it's available on Ledger Live.

## Prerequisites

- **Ledger Stax** (or Nano S/S+/X/Flex) with latest firmware
- **Docker Desktop** installed and running
- **Node.js 18+** and npm
- **Python 3.8+** and pip
- A USB-C cable to connect your Ledger

## Step 1: Clone the Repository

```bash
git clone https://github.com/zzachwwins/xrs_mainnet_ledger.git
cd xrs_mainnet_ledger
```

## Step 2: Build the App

### For Ledger Stax:
```bash
docker run --rm -v "$(pwd)":/app \
  ghcr.io/ledgerhq/ledger-app-builder/ledger-app-builder:latest \
  bash -c "cd /app && make -C app BOLOS_SDK=\$STAX_SDK"
```

### For Ledger Nano S Plus:
```bash
docker run --rm -v "$(pwd)":/app \
  ghcr.io/ledgerhq/ledger-app-builder/ledger-app-builder:latest \
  bash -c "cd /app && make -C app BOLOS_SDK=\$NANOSP_SDK"
```

### For Ledger Nano X:
```bash
docker run --rm -v "$(pwd)":/app \
  ghcr.io/ledgerhq/ledger-app-builder/ledger-app-builder:latest \
  bash -c "cd /app && make -C app BOLOS_SDK=\$NANOX_SDK"
```

The compiled binary will be at `app/bin/app.elf`.

## Step 3: Install ledgerctl

```bash
pip install ledgerhq-ledgerctl
```

## Step 4: Enable Developer Mode

On your Ledger device:
1. Open **Settings**
2. Go to **Developer** section
3. Enable **Developer mode** (if not already)

## Step 5: Connect and Install

1. Connect your Ledger via USB
2. Unlock it with your PIN
3. Run:

```bash
# Install the app
ledgerctl install app/bin/app.elf
```

4. Confirm the installation on your Ledger device when prompted

## Step 6: Verify Installation

The **Xeris** app should now appear on your device. Open it.

## Step 7: Get Your XRS Address

### Using the CLI:
```bash
cd client
npm install
npx ts-node src/cli.ts address --confirm
```

This will:
- Derive your XRS address from the Ledger
- Display it on the Ledger screen for you to verify
- Print the address to your terminal

**Write down your address** — this is where you'll send XRS.

## Step 8: Check Balance / Receive XRS

```bash
# Check your balance
npx ts-node src/cli.ts balance YOUR_ADDRESS_HERE
```

Send XRS to the address displayed. The tokens are secured by your Ledger's
private key.

## Step 9: Send XRS (Sign Transactions)

```bash
npx ts-node src/cli.ts transfer RECIPIENT_ADDRESS 10.5
```

This will:
1. Build the transfer transaction
2. Send it to your Ledger for signing
3. Display the amount and recipient on the Ledger screen
4. Wait for your approval on the device
5. Return the signed transaction

## Troubleshooting

### "No Ledger device found"
- Make sure the device is connected, unlocked, and the Xeris app is open
- Try a different USB cable or port
- On Linux, you may need udev rules: https://support.ledger.com/article/4494505

### "CLA not supported"
- Make sure the Xeris app is open on the device (not the dashboard)

### Build errors
- Ensure Docker is running
- Try pulling the latest builder image:
  ```bash
  docker pull ghcr.io/ledgerhq/ledger-app-builder/ledger-app-builder:latest
  ```

### "Sideloading not allowed"
- Enable Developer Mode in your Ledger's settings
- Make sure your firmware is up to date

## Security Notes

- **Never share your recovery phrase** — it protects all apps on your Ledger
- **Always verify on-device** — use `--confirm` when getting addresses
- **Check amounts on screen** — always verify what your Ledger displays before
  approving a transaction
- The Xeris app derives keys at path `m/44'/9000'/0'/0'` by default
