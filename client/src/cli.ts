#!/usr/bin/env node
/**
 * Xeris Ledger CLI — interact with the Xeris app on a connected Ledger device.
 *
 * Usage:
 *   npx ts-node src/cli.ts version
 *   npx ts-node src/cli.ts address [--confirm] [--path "44'/9000'/0'/0'"]
 *   npx ts-node src/cli.ts balance <address>
 *   npx ts-node src/cli.ts transfer <to> <amount_xrs> [--path "44'/9000'/0'/0'"]
 */

import { XerisLedger } from "./Xeris";
import { XerisTransaction, createTransferInstruction } from "./serialization";
import { base58Decode, lamportsToXrs } from "./utils";
import { DEFAULT_PATH } from "./types";

const RPC_URL = "https://mainnetrpc.xerisweb.com";

async function rpcCall(method: string, params: unknown[] = []): Promise<unknown> {
    const res = await fetch(RPC_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 }),
    });
    const json = (await res.json()) as { result?: unknown; error?: unknown };
    if (json.error) throw new Error(`RPC error: ${JSON.stringify(json.error)}`);
    return json.result;
}

async function getTransport(): Promise<import("@ledgerhq/hw-transport").default> {
    try {
        const TransportNodeHid = (await import("@ledgerhq/hw-transport-node-hid")).default;
        return await TransportNodeHid.create(5000);
    } catch {
        console.error("No Ledger device found. Make sure it is connected, unlocked, and the Xeris app is open.");
        process.exit(1);
    }
}

async function cmdVersion(): Promise<void> {
    const transport = await getTransport();
    const xeris = new XerisLedger(transport);
    const v = await xeris.getVersion();
    console.log(`Xeris Ledger app v${v.major}.${v.minor}.${v.patch}`);
    await transport.close();
}

async function cmdAddress(confirm: boolean, path: string): Promise<void> {
    const transport = await getTransport();
    const xeris = new XerisLedger(transport);
    const { publicKey, address } = await xeris.getAddress(path, confirm);
    console.log(`Path:       ${path}`);
    console.log(`Public Key: ${publicKey.toString("hex")}`);
    console.log(`Address:    ${address}`);
    if (confirm) {
        console.log("(Verify the address matches what your Ledger displays)");
    }
    await transport.close();
}

async function cmdBalance(address: string): Promise<void> {
    const result = (await rpcCall("getBalance", [address])) as {
        context: { slot: number };
        value: number;
    };
    console.log(`Address: ${address}`);
    console.log(`Balance: ${lamportsToXrs(BigInt(result.value))} XRS`);
    console.log(`Slot:    ${result.context.slot}`);
}

async function cmdTransfer(to: string, amountXrs: string, path: string): Promise<void> {
    const lamports = BigInt(Math.round(parseFloat(amountXrs) * 1_000_000_000));
    if (lamports <= 0n) {
        console.error("Amount must be positive.");
        process.exit(1);
    }

    console.log(`Preparing transfer of ${lamportsToXrs(lamports)} XRS to ${to}...`);

    const transport = await getTransport();
    const xeris = new XerisLedger(transport);

    const { publicKey, address: fromAddress } = await xeris.getAddress(path, false);
    console.log(`From: ${fromAddress}`);

    const balanceResult = (await rpcCall("getBalance", [fromAddress])) as {
        context: { slot: number };
        value: number;
    };
    const balance = BigInt(balanceResult.value);
    if (balance < lamports) {
        console.error(`Insufficient balance: ${lamportsToXrs(balance)} XRS`);
        await transport.close();
        process.exit(1);
    }

    const blockhashResult = (await rpcCall("getLatestBlockhash")) as {
        value: { blockhash: string; lastValidBlockHeight: number };
    };
    const blockhashHex = blockhashResult.value.blockhash;
    const blockhash = Buffer.from(blockhashHex, "hex");

    const toPubkey = Buffer.from(base58Decode(to));
    if (toPubkey.length !== 32) {
        console.error("Invalid recipient address.");
        await transport.close();
        process.exit(1);
    }

    const tx = new XerisTransaction(publicKey, blockhash);
    const ix = createTransferInstruction(publicKey, toPubkey, lamports);
    tx.addInstruction(ix.programId, ix.keys, ix.data);

    const message = tx.serializeMessage();
    console.log("Please confirm the transaction on your Ledger device...");

    const { signature } = await xeris.signTransaction(path, message);
    console.log(`Signature: ${signature.toString("hex")}`);
    console.log(`\nTransaction signed successfully.`);
    console.log(`Last valid block height: ${blockhashResult.value.lastValidBlockHeight}`);

    await transport.close();
}

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const command = args[0];

    if (!command || command === "help" || command === "--help") {
        console.log(`
Xeris Ledger CLI

Commands:
  version                          Show Ledger app version
  address [--confirm] [--path P]   Get XRS address from Ledger
  balance <address>                Check XRS balance
  transfer <to> <amount> [--path]  Sign a transfer on Ledger

Options:
  --confirm    Display address on Ledger for verification
  --path P     BIP44 path (default: ${DEFAULT_PATH})

Examples:
  npx ts-node src/cli.ts version
  npx ts-node src/cli.ts address --confirm
  npx ts-node src/cli.ts balance 5KQH7...
  npx ts-node src/cli.ts transfer 5KQH7... 10.5
`);
        return;
    }

    const flagIndex = (flag: string): number => args.indexOf(flag);
    const getFlag = (flag: string): string | undefined => {
        const idx = flagIndex(flag);
        return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
    };
    const hasFlag = (flag: string): boolean => args.includes(flag);
    const path = getFlag("--path") ?? DEFAULT_PATH;

    switch (command) {
        case "version":
            await cmdVersion();
            break;
        case "address":
            await cmdAddress(hasFlag("--confirm"), path);
            break;
        case "balance":
            if (!args[1] || args[1].startsWith("--")) {
                console.error("Usage: balance <address>");
                process.exit(1);
            }
            await cmdBalance(args[1]);
            break;
        case "transfer":
            if (!args[1] || !args[2]) {
                console.error("Usage: transfer <to_address> <amount_xrs>");
                process.exit(1);
            }
            await cmdTransfer(args[1], args[2], path);
            break;
        default:
            console.error(`Unknown command: ${command}. Run with --help for usage.`);
            process.exit(1);
    }
}

main().catch((err) => {
    console.error("Error:", err.message || err);
    process.exit(1);
});
