"""Optional Rust membership checker for the investigation tools."""
import ipaddress
import os
import subprocess


def contains(cidr: str, address: str) -> bool:
    network = ipaddress.ip_network(cidr, strict=False)
    ip = ipaddress.ip_address(address)
    executable = os.getenv("CIDR_CHECK_BINARY")
    if not executable:
        return ip.version == network.version and ip in network
    result = subprocess.run([executable, str(network), str(ip)], capture_output=True,
                            text=True, timeout=2, check=True)
    if result.stdout.strip() not in ("true", "false"):
        raise ValueError("Invalid Rust checker response")
    return result.stdout.strip() == "true"
