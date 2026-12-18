# Browsers

The browser is most likely the program you use the most on your PC.
For me, the browser you install and the search engine you use are important choices.
If you're interested this link lists privacy features tested across many browsers: https://privacytests.org/
I choose Gecko-based browsers (Firefox, ...) or Brave as Chromium-based, but debloated.


## Debloat Brave:
Run this in PowerShell opened as administrator:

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


## Remove Policies:
```
Remove-Item -Path "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave" -Recurse
```


## Check it worked:
Search for `brave://policy` and you should be able to see all the policies introduced in the Debloat step.
To test it go to `brave://wallet`: it should show a page that fails to load.
