#!/usr/bin/env python
"""
One-time script to generate admin TOTP secret and display setup information.

Usage:
    python backend/scripts/generate_admin_totp.py
    python backend/scripts/generate_admin_totp.py --password "YourStrongPass123!"
"""

import argparse
import sys


def main():
    try:
        import pyotp
    except ImportError:
        print("ERROR: pyotp not installed. Run: pip install pyotp")
        sys.exit(1)

    try:
        from passlib.context import CryptContext
    except ImportError:
        print("ERROR: passlib not installed. Run: pip install passlib[bcrypt]")
        sys.exit(1)

    parser = argparse.ArgumentParser(
        description="Generate admin TOTP secret and password hash"
    )
    parser.add_argument(
        "--password", help="Admin password to hash (if not provided, will prompt)"
    )
    parser.add_argument(
        "--totp-secret",
        help="Existing TOTP secret (if not provided, generates new one)",
    )
    args = parser.parse_args()

    # Password
    if args.password:
        password = args.password
    else:
        import getpass

        password = getpass.getpass("Enter admin password (min 16 chars): ")

    if len(password) < 16:
        print("ERROR: Password must be at least 16 characters")
        sys.exit(1)

    # Hash password
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    password_hash = pwd_context.hash(password)

    # TOTP secret
    totp_secret = args.totp_secret or pyotp.random_base32()
    totp = pyotp.TOTP(totp_secret)

    # QR code URI
    issuer = "INCI Analyzer Admin"
    account = "admin"
    provisioning_uri = totp.provisioning_uri(name=account, issuer_name=issuer)

    print("\n" + "=" * 60)
    print("ADMIN PANEL SETUP")
    print("=" * 60)
    print("\n[1] Add these to your .env file:\n")
    print(f"ADMIN_PANEL_PASSWORD_HASH={password_hash}")
    print(f"ADMIN_PANEL_TOTP_SECRET={totp_secret}")
    print("\n[2] Scan this QR code URI with Google Authenticator / Authy:")
    print(f"\n{provisioning_uri}")

    # Try to generate QR code image
    try:
        import qrcode

        qr = qrcode.QRCode()
        qr.add_data(provisioning_uri)
        qr.make(fit=True)

        # Save to file
        img = qr.make_image(fill_color="black", back_color="white")
        qr_path = "admin-qr.png"
        img.save(qr_path)
        print(f"\n[3] QR code image saved to: {qr_path}")
        print("    Open admin-qr.png and scan with your authenticator app")
    except ImportError:
        print("\n[3] Install qrcode for QR image: pip install qrcode[pil]")
        print("    Or manually enter the TOTP secret into your authenticator app")

    print(f"\n[4] Current TOTP code (verify setup): {totp.now()}")
    print("\n" + "=" * 60)
    print("IMPORTANT: Store the TOTP secret safely. If lost, you cannot log in.")
    print("=" * 60 + "\n")


if __name__ == "__main__":
    main()
