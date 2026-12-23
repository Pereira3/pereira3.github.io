# Browsers

The browser is most likely the program you use the most on your PC.

For me, the browser you install and the search engine you use are important choices. I highly advise you to install at least the uBlock Origin extension, to avoid the browser's built-in password manager if you can, as it's weaker and more prone to exploits, and, if privacy and usage data concern you, to use DuckDuckGo as your search engine instead of Google.

If you're interested this link lists privacy features tested across many browsers: https://privacytests.org/
If you'd like to know more about these privacy questions, this video from Proton explains them well: https://youtu.be/dUCYSYOJzB8

The browser I used in the past, and still use in some cases, is Zen, a Gecko-based fork of Firefox and a good alternative if you want to avoid Google's Chromium-based browsers. My main browser and go-to today is Brave.


## Debloat Brave:
Brave is a good Chromium-based choice for privacy, but it ships with extras most people don't need, like Rewards, Wallet, VPN and Leo AI.

They can be turned off with the following commands. On Windows, run in PowerShell opened as administrator:

```
New-Item -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Force | Out-Null
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveRewardsDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveNewsDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveTalkDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "SyncDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveWalletDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveVPNDisabled" -Type DWord -Value 1
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "BraveAIChatEnabled" -Type DWord -Value 0
Set-ItemProperty -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Name "TorDisabled" -Type DWord -Value 1
```
These commands set Brave's policies, the settings companies use to manage browsers, to turn off its extras:
Rewards, News, Talk, Sync, Wallet, VPN, the Leo AI chat and Tor windows.

On Linux, run in a terminal:

```
sudo mkdir -p /etc/brave/policies/managed
echo '{
  "BraveRewardsDisabled": true,
  "BraveWalletDisabled": true,
  "BraveVPNDisabled": true,
  "BraveAIChatEnabled": false,
  "BraveNewsDisabled": true,
  "BraveTalkDisabled": true,
  "TorDisabled": true,
  "BraveP3AEnabled": false,
  "BraveStatsPingEnabled": false,
  "BraveWebDiscoveryEnabled": false
}' | sudo tee /etc/brave/policies/managed/debloat.json
```
The Linux list leaves Sync on and also turns off Brave's usage reports: P3A analytics, the daily stats ping and Web Discovery.


## Remove Policies:
On Windows:
```
Remove-Item -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Recurse
```
On Linux:
```
sudo rm /etc/brave/policies/managed/debloat.json
```


## Check it worked:
Search for `brave://policy` and you should be able to see all the policies introduced in the Debloat step.
To test it go to `brave://wallet`: it should show a page that fails to load.
