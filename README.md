# mire-diag

Assistant de diagnostic de connexion - site statique.

## Description

**mire-diag** est un outil web statique qui guide les utilisateurs pas a pas dans le diagnostic de leurs problemes de connexion a des services SSH, VNC (over TLS) ou web, depuis Windows, macOS ou Linux.

Ses objectifs :
- Guider les utilisateurs peu experimentes pour collecter des informations de diagnostic
- Adapter les commandes a l'OS et au client utilise
- Afficher automatiquement les adresses IPv4/IPv6 publiques de l'utilisateur
- Generer un rapport structure pret a coller dans un ticket de support

**Tout fonctionne cote client** : aucune donnee saisie n'est envoyee a un serveur. La detection des IP publiques interroge des services tiers, comme indique dans la section Confidentialite.

## Acces

Site disponible sur GitHub Pages : https://vignemail1.github.io/mire-diag/

## Fonctionnalites

### Bandeau IP (visible des l'ouverture)
- Detection automatique de l'IPv4 et IPv6 publiques via des APIs tierces
- Bouton "Copier" pour chaque adresse, avec feedback visuel
- Fallback si une version IP n'est pas disponible

### Wizard en 6 etapes

| Etape | Contenu |
|-------|---------|
| 1 | Choix service (SSH/VNC/Web/TCP/UDP), OS, client, adresse, port, VPN/proxy, message d'erreur |
| 2 | Resolution DNS - commande adaptee a l'OS |
| 3 | Test de connectivite reseau (ping) |
| 4 | Chemin reseau (traceroute / mtr) |
| 5 | Test de connexion au service (PowerShell sous Windows, nc/ssh/curl sous macOS et Linux) |
| 6 | Rapport structure pret a coller dans un ticket |

### Services et clients supportes

**SSH**
- Windows : OpenSSH (PowerShell/CMD), SSH via WSL, MobaXterm
- macOS / Linux : SSH natif

**VNC (over TLS)**
- Tous OS : TurboVNC, TigerVNC / autre client compatible
- Test du port TCP : PortQry v2 (`PortQry.exe -n hôte -p tcp -e port`) sous Windows ; `nc` sous macOS/Linux. PortQry doit être téléchargé et installé séparément depuis le [Centre de téléchargement Microsoft](https://www.microsoft.com/en-us/download/details.aspx?id=17148).
- Le test du port vérifie la connectivité TCP, pas la négociation TLS ni l'authentification VNC.

**Web**
- Windows : Chrome, Firefox, Edge
- macOS : Chrome, Firefox, Safari
- Linux : Chrome/Chromium, Firefox
- Test avec `curl -v` (Windows : `curl.exe -v` dans PowerShell)

**TCP et UDP**
- TCP et UDP : PortQry v2 sous Windows (`PortQry.exe -n hôte -p tcp|udp -e port`), à installer séparément depuis le [Centre de téléchargement Microsoft](https://www.microsoft.com/en-us/download/details.aspx?id=17148). Si PortQry n'est pas disponible, `Test-NetConnection -ComputerName hôte -Port port` teste TCP seulement.
- UDP : une réponse applicative peut confirmer que le service répond. Sans réponse, PortQry peut afficher `LISTENING OR FILTERED` ; cela ne permet pas de distinguer un service silencieux d'un filtrage réseau.

### Commandes de diagnostic generees

| Test | Windows (PowerShell) | macOS/Linux |
|------|----------------------|-------------|
| DNS IPv4 / IPv6 | `nslookup -type=A hôte` / `nslookup -type=AAAA hôte` | `dig A hôte` / `dig AAAA hôte` |
| Ping IPv4 / IPv6 | `ping -n 4 hôte` / `ping -6 -n 4 hôte` | `ping -c 4 hôte` / `ping6 -c 4 hôte` (macOS), `ping -6 -c 4 hôte` (Linux) |
| Traceroute IPv4 / IPv6 | `tracert -d hôte` / `tracert -6 -d hôte` | `traceroute hôte` / `traceroute6 hôte` (macOS), `traceroute -6 hôte` (Linux) |
| Test TCP | `PortQry.exe -n hôte -p tcp -e port` (PortQry v2 à installer) ; sinon `Test-NetConnection -ComputerName hôte -Port port` | `nc -z -v -w 5 hôte port` |
| SSH détaillé | `ssh -vvv [-p port] hôte` (OpenSSH installé) | `ssh -vvv [-p port] hôte` |
| HTTP / HTTPS | `curl.exe -v --connect-timeout 10 http[s]://hôte[:port]/` | `curl -v --connect-timeout 10 http[s]://hôte[:port]/` |
| Test UDP | `PortQry.exe -n hôte -p udp -e port` (résultat parfois indéterminé si le service ne répond pas) | `nc -u` (un échange applicatif est nécessaire pour conclure) |

## Structure du depot

```
mire-diag/
|-- index.html              # Page principale, wizard HTML
|-- assets/
|   |-- css/
|   |   `-- style.css       # Feuille de style
|   `-- js/
|       |-- ip-detect.js    # Detection IPv4/IPv6 (bandeau)
|       |-- commands.js     # Dictionnaire des commandes par OS/service
|       |-- wizard.js       # Logique navigation et mise a jour dynamique
|       `-- report.js       # Generation du rapport final
`-- README.md
```

## Confidentialite

- Aucune donnee saisie n'est transmise a un serveur
- Les adresses IP sont detectees via des requetes vers `api4.ipify.org` et `api6.ipify.org` (ou equivalents)
- Tout le traitement se fait dans le navigateur
- Aucun cookie, aucun tracking, aucun script tiers sauf les endpoints IP

## Deploiement

Le site est servi directement par GitHub Pages depuis la branche `main`.
Il peut aussi etre heberge sur n'importe quel serveur web statique (Nginx, Apache, Caddy, etc.) sans configuration specifique.

## Licence

MIT
