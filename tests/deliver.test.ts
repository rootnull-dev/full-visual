import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deliveryRoot, findDriveRoots } from "../scripts/lib/deliver";

describe("delivery folder", () => {
  it("finds Google Drive for desktop 'My Drive' mounts and ignores other cloud providers", () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "fv-home-"));
    const cs = path.join(home, "Library", "CloudStorage");
    fs.mkdirSync(path.join(cs, "GoogleDrive-a@example.com", "My Drive"), { recursive: true });
    fs.mkdirSync(path.join(cs, "GoogleDrive-a@example.com", "Shared drives"), { recursive: true });
    fs.mkdirSync(path.join(cs, "Dropbox"), { recursive: true });
    // the macOS mount layout, checked on every OS (Windows looks for drive letters instead)
    expect(findDriveRoots(home, "darwin")).toEqual([path.join(cs, "GoogleDrive-a@example.com", "My Drive")]);
    expect(deliveryRoot(undefined, home, "darwin")?.via).toBe("Google Drive for desktop");
  });

  it("returns null without Drive, and an explicit folder wins", () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "fv-home-"));
    const prev = process.env.FV_DELIVER_DIR;
    delete process.env.FV_DELIVER_DIR;
    expect(deliveryRoot(undefined, home)).toBeNull();
    expect(deliveryRoot("~/Reels", home)).toEqual({ root: path.join(home, "Reels"), via: "--dir" });
    if (prev !== undefined) process.env.FV_DELIVER_DIR = prev;
  });

  it("finds the Windows Google Drive letter's 'My Drive'", () => {
    const g = fs.mkdtempSync(path.join(os.tmpdir(), "fv-g-"));
    const h = fs.mkdtempSync(path.join(os.tmpdir(), "fv-h-"));
    fs.mkdirSync(path.join(h, "My Drive"));
    expect(findDriveRoots(os.homedir(), "win32", [g, h])).toEqual([path.join(h, "My Drive")]);
  });
});
