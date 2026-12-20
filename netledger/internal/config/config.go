// Package config reads NetLedger's settings.
// Settings come from environment variables. On a laptop they can also live in a
// .env file in the project folder (.env.example lists every setting).
package config

import (
	"bufio"
	"net"
	"net/url"
	"os"
	"os/user"
	"strings"
)

// Config holds every setting the server needs.
type Config struct {
	ListenAddr string // where the web server listens, e.g. 127.0.0.1:8080
	WebDir     string // folder with the built screens
	Author     string // the name written on every commit, until sign-in arrives

	DBHost     string
	DBPort     string
	DBName     string
	DBUser     string
	DBPassword string
	DBSSLMode  string // "disable" on this laptop, "require" for a cloud database
}

// Load reads the .env file (if there is one) and then the environment.
func Load() Config {
	loadDotEnv(".env")
	return Config{
		ListenAddr: get("NETLEDGER_LISTEN", "127.0.0.1:8080"),
		WebDir:     get("NETLEDGER_WEB_DIR", "web/dist"),
		Author:     get("NETLEDGER_AUTHOR", windowsUser()),
		DBHost:     get("NETLEDGER_DB_HOST", "127.0.0.1"),
		DBPort:     get("NETLEDGER_DB_PORT", "5432"),
		DBName:     get("NETLEDGER_DB_NAME", "netledger"),
		DBUser:     get("NETLEDGER_DB_USER", "netledger"),
		DBPassword: get("NETLEDGER_DB_PASSWORD", ""),
		DBSSLMode:  get("NETLEDGER_DB_SSLMODE", "disable"),
	}
}

// DatabaseURL builds the PostgreSQL connection address from the settings.
func (c Config) DatabaseURL() string {
	address := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(c.DBUser, c.DBPassword),
		Host:     net.JoinHostPort(c.DBHost, c.DBPort),
		Path:     c.DBName,
		RawQuery: "sslmode=" + c.DBSSLMode,
	}
	return address.String()
}

// windowsUser is the signed-in user name, without the domain (Contoso\name becomes name).
func windowsUser() string {
	current, err := user.Current()
	if err != nil {
		return "unknown"
	}
	name := current.Username
	if i := strings.LastIndex(name, `\`); i >= 0 {
		name = name[i+1:]
	}
	return name
}

// get returns an environment variable, or the fallback when it is not set.
func get(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}

// loadDotEnv copies NAME=VALUE lines from a .env file into the environment.
// Values already set in the environment win. A missing file is fine.
func loadDotEnv(path string) {
	file, err := os.Open(path)
	if err != nil {
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		name, value, found := strings.Cut(line, "=")
		name = strings.TrimSpace(name)
		if found && os.Getenv(name) == "" {
			os.Setenv(name, strings.TrimSpace(value))
		}
	}
}
