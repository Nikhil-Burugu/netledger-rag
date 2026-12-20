use std::env;
use std::net::IpAddr;

fn numeric(ip: IpAddr) -> (u128, u32) {
    match ip {
        IpAddr::V4(v) => (u32::from(v) as u128, 32),
        IpAddr::V6(v) => (u128::from(v), 128),
    }
}

fn contains(cidr: &str, address: &str) -> Result<bool, String> {
    let (network, prefix) = cidr.split_once('/').ok_or("Missing prefix")?;
    let network: IpAddr = network.parse().map_err(|_| "Invalid network")?;
    let address: IpAddr = address.parse().map_err(|_| "Invalid address")?;
    let prefix: u32 = prefix.parse().map_err(|_| "Invalid prefix")?;
    let (network, width) = numeric(network);
    let (address, address_width) = numeric(address);
    if prefix > width { return Err("Prefix out of range".into()); }
    if width != address_width { return Ok(false); }
    if prefix == 0 { return Ok(true); }
    Ok((network >> (width-prefix)) == (address >> (width-prefix)))
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 3 {
        eprintln!("Usage: cidr-check CIDR IP");
        std::process::exit(2);
    }
    match contains(&args[1], &args[2]) {
        Ok(result) => println!("{result}"),
        Err(error) => { eprintln!("{error}"); std::process::exit(2); }
    }
}

#[cfg(test)]
mod tests {
    use super::contains;
    #[test]
    fn membership() {
        assert_eq!(contains("172.20.4.0/24", "172.20.4.37"), Ok(true));
        assert_eq!(contains("172.20.4.0/24", "172.20.5.1"), Ok(false));
        assert_eq!(contains("2001:db8::/32", "2001:db8::1"), Ok(true));
        assert!(contains("172.20.4.0/99", "172.20.4.1").is_err());
    }
}
