// Embedded Live 11 drum-rack XML templates, sourced from
// https://github.com/danikavu/Ableton-Drum-Rack (MIT). The blank-rack
// XML is the outer shell with an empty BranchPresets element; we
// parse it, mutate fields per pad off the branch template, and
// append. Live 11 .adg files open fine in Live 12.

/* eslint-disable max-len */
export const ABLETON_BLANK_DRUM_RACK_XML = `
<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="11.0_433" SchemaChangeCount="6" Creator="Ableton Live 11.0.10" Revision="7ddf9fabd37b5275976c943adf92749eb7392f76">
	<GroupDevicePreset>
		<OverwriteProtectionNumber Value="2816" />
		<Device>
			<DrumGroupDevice Id="0">
				<LomId Value="0" />
				<LomIdView Value="0" />
				<IsExpanded Value="true" />
				<On>
					<LomId Value="0" />
					<Manual Value="true" />
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<MidiCCOnOffThresholds>
						<Min Value="64" />
						<Max Value="127" />
					</MidiCCOnOffThresholds>
				</On>
				<ModulationSourceCount Value="0" />
				<ParametersListWrapper LomId="0" />
				<Pointee Id="0" />
				<LastSelectedTimeableIndex Value="0" />
				<LastSelectedClipEnvelopeIndex Value="0" />
				<LastPresetRef>
					<Value>
						<AbletonDefaultPresetRef Id="0">
							<FileRef>
								<RelativePathType Value="5" />
								<RelativePath Value="Racks/Drum Racks/Drum Rack" />
								<Path Value="C:/ProgramData/Ableton/Live 11 Suite/Resources/Core Library/Racks/Drum Racks/Drum Rack" />
								<Type Value="1" />
								<LivePackName Value="Core Library" />
								<LivePackId Value="www.ableton.com/0" />
								<OriginalFileSize Value="0" />
								<OriginalCrc Value="0" />
							</FileRef>
							<DeviceId Name="DrumGroupDevice" />
						</AbletonDefaultPresetRef>
					</Value>
				</LastPresetRef>
				<LockedScripts />
				<IsFolded Value="false" />
				<ShouldShowPresetName Value="true" />
				<UserName Value="" />
				<Annotation Value="" />
				<SourceContext>
					<Value />
				</SourceContext>
				<OverwriteProtectionNumber Value="2816" />
				<Branches />
				<IsBranchesListVisible Value="false" />
				<IsReturnBranchesListVisible Value="false" />
				<IsRangesEditorVisible Value="false" />
				<AreDevicesVisible Value="true" />
				<NumVisibleMacroControls Value="8" />
				<MacroControls.0>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.0>
				<MacroControls.1>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.1>
				<MacroControls.2>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.2>
				<MacroControls.3>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.3>
				<MacroControls.4>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.4>
				<MacroControls.5>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.5>
				<MacroControls.6>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.6>
				<MacroControls.7>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.7>
				<MacroControls.8>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.8>
				<MacroControls.9>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.9>
				<MacroControls.10>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.10>
				<MacroControls.11>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.11>
				<MacroControls.12>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.12>
				<MacroControls.13>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.13>
				<MacroControls.14>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.14>
				<MacroControls.15>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</MacroControls.15>
				<MacroDisplayNames.0 Value="Macro 1" />
				<MacroDisplayNames.1 Value="Macro 2" />
				<MacroDisplayNames.2 Value="Macro 3" />
				<MacroDisplayNames.3 Value="Macro 4" />
				<MacroDisplayNames.4 Value="Macro 5" />
				<MacroDisplayNames.5 Value="Macro 6" />
				<MacroDisplayNames.6 Value="Macro 7" />
				<MacroDisplayNames.7 Value="Macro 8" />
				<MacroDisplayNames.8 Value="Macro 9" />
				<MacroDisplayNames.9 Value="Macro 10" />
				<MacroDisplayNames.10 Value="Macro 11" />
				<MacroDisplayNames.11 Value="Macro 12" />
				<MacroDisplayNames.12 Value="Macro 13" />
				<MacroDisplayNames.13 Value="Macro 14" />
				<MacroDisplayNames.14 Value="Macro 15" />
				<MacroDisplayNames.15 Value="Macro 16" />
				<MacroDefaults.0 Value="0" />
				<MacroDefaults.1 Value="0" />
				<MacroDefaults.2 Value="0" />
				<MacroDefaults.3 Value="0" />
				<MacroDefaults.4 Value="0" />
				<MacroDefaults.5 Value="0" />
				<MacroDefaults.6 Value="0" />
				<MacroDefaults.7 Value="0" />
				<MacroDefaults.8 Value="0" />
				<MacroDefaults.9 Value="0" />
				<MacroDefaults.10 Value="0" />
				<MacroDefaults.11 Value="0" />
				<MacroDefaults.12 Value="0" />
				<MacroDefaults.13 Value="0" />
				<MacroDefaults.14 Value="0" />
				<MacroDefaults.15 Value="0" />
				<MacroAnnotations.0 Value="" />
				<MacroAnnotations.1 Value="" />
				<MacroAnnotations.2 Value="" />
				<MacroAnnotations.3 Value="" />
				<MacroAnnotations.4 Value="" />
				<MacroAnnotations.5 Value="" />
				<MacroAnnotations.6 Value="" />
				<MacroAnnotations.7 Value="" />
				<MacroAnnotations.8 Value="" />
				<MacroAnnotations.9 Value="" />
				<MacroAnnotations.10 Value="" />
				<MacroAnnotations.11 Value="" />
				<MacroAnnotations.12 Value="" />
				<MacroAnnotations.13 Value="" />
				<MacroAnnotations.14 Value="" />
				<MacroAnnotations.15 Value="" />
				<ForceDisplayGenericValue.0 Value="false" />
				<ForceDisplayGenericValue.1 Value="false" />
				<ForceDisplayGenericValue.2 Value="false" />
				<ForceDisplayGenericValue.3 Value="false" />
				<ForceDisplayGenericValue.4 Value="false" />
				<ForceDisplayGenericValue.5 Value="false" />
				<ForceDisplayGenericValue.6 Value="false" />
				<ForceDisplayGenericValue.7 Value="false" />
				<ForceDisplayGenericValue.8 Value="false" />
				<ForceDisplayGenericValue.9 Value="false" />
				<ForceDisplayGenericValue.10 Value="false" />
				<ForceDisplayGenericValue.11 Value="false" />
				<ForceDisplayGenericValue.12 Value="false" />
				<ForceDisplayGenericValue.13 Value="false" />
				<ForceDisplayGenericValue.14 Value="false" />
				<ForceDisplayGenericValue.15 Value="false" />
				<AreMacroControlsVisible Value="false" />
				<IsAutoSelectEnabled Value="true" />
				<ChainSelector>
					<LomId Value="0" />
					<Manual Value="0" />
					<MidiControllerRange>
						<Min Value="0" />
						<Max Value="127" />
					</MidiControllerRange>
					<AutomationTarget Id="0">
						<LockEnvelope Value="0" />
					</AutomationTarget>
					<ModulationTarget Id="0">
						<LockEnvelope Value="0" />
					</ModulationTarget>
				</ChainSelector>
				<ChainSelectorRelativePosition Value="-1073741824" />
				<ViewsToRestoreWhenUnfolding Value="0" />
				<ReturnBranches />
				<BranchesSplitterProportion Value="0.5" />
				<ShowBranchesInSessionMixer Value="false" />
				<MacroColor.0 Value="-1" />
				<MacroColor.1 Value="-1" />
				<MacroColor.2 Value="-1" />
				<MacroColor.3 Value="-1" />
				<MacroColor.4 Value="-1" />
				<MacroColor.5 Value="-1" />
				<MacroColor.6 Value="-1" />
				<MacroColor.7 Value="-1" />
				<MacroColor.8 Value="-1" />
				<MacroColor.9 Value="-1" />
				<MacroColor.10 Value="-1" />
				<MacroColor.11 Value="-1" />
				<MacroColor.12 Value="-1" />
				<MacroColor.13 Value="-1" />
				<MacroColor.14 Value="-1" />
				<MacroColor.15 Value="-1" />
				<LockId Value="0" />
				<LockSeal Value="0" />
				<ChainsListWrapper LomId="0" />
				<ReturnChainsListWrapper LomId="0" />
				<MacroVariations>
					<MacroSnapshots />
				</MacroVariations>
				<ExcludeMacroFromRandomization.0 Value="false" />
				<ExcludeMacroFromRandomization.1 Value="false" />
				<ExcludeMacroFromRandomization.2 Value="false" />
				<ExcludeMacroFromRandomization.3 Value="false" />
				<ExcludeMacroFromRandomization.4 Value="false" />
				<ExcludeMacroFromRandomization.5 Value="false" />
				<ExcludeMacroFromRandomization.6 Value="false" />
				<ExcludeMacroFromRandomization.7 Value="false" />
				<ExcludeMacroFromRandomization.8 Value="false" />
				<ExcludeMacroFromRandomization.9 Value="false" />
				<ExcludeMacroFromRandomization.10 Value="false" />
				<ExcludeMacroFromRandomization.11 Value="false" />
				<ExcludeMacroFromRandomization.12 Value="false" />
				<ExcludeMacroFromRandomization.13 Value="false" />
				<ExcludeMacroFromRandomization.14 Value="false" />
				<ExcludeMacroFromRandomization.15 Value="false" />
				<ExcludeMacroFromSnapshots.0 Value="false" />
				<ExcludeMacroFromSnapshots.1 Value="false" />
				<ExcludeMacroFromSnapshots.2 Value="false" />
				<ExcludeMacroFromSnapshots.3 Value="false" />
				<ExcludeMacroFromSnapshots.4 Value="false" />
				<ExcludeMacroFromSnapshots.5 Value="false" />
				<ExcludeMacroFromSnapshots.6 Value="false" />
				<ExcludeMacroFromSnapshots.7 Value="false" />
				<ExcludeMacroFromSnapshots.8 Value="false" />
				<ExcludeMacroFromSnapshots.9 Value="false" />
				<ExcludeMacroFromSnapshots.10 Value="false" />
				<ExcludeMacroFromSnapshots.11 Value="false" />
				<ExcludeMacroFromSnapshots.12 Value="false" />
				<ExcludeMacroFromSnapshots.13 Value="false" />
				<ExcludeMacroFromSnapshots.14 Value="false" />
				<ExcludeMacroFromSnapshots.15 Value="false" />
				<AreMacroVariationsControlsVisible Value="false" />
				<ChainSelectorFilterMidiCtrl Value="false" />
				<RangeTypeIndex Value="1" />
				<ShowsZonesInsteadOfNoteNames Value="true" />
				<IsMidiSectionVisible Value="false" />
				<AreSendsVisible Value="false" />
				<ArePadsVisible Value="true" />
				<PadScrollPosition Value="19" />
				<DrumPadsListWrapper LomId="0" />
				<VisibleDrumPadsListWrapper LomId="0" />
			</DrumGroupDevice>
		</Device>
		<PresetRef>
			<AbletonDefaultPresetRef Id="0">
				<FileRef>
					<RelativePathType Value="5" />
					<RelativePath Value="Racks/Drum Racks/Drum Rack" />
					<Path Value="C:/ProgramData/Ableton/Live 11 Suite/Resources/Core Library/Racks/Drum Racks/Drum Rack" />
					<Type Value="1" />
					<LivePackName Value="Core Library" />
					<LivePackId Value="www.ableton.com/0" />
					<OriginalFileSize Value="0" />
					<OriginalCrc Value="0" />
				</FileRef>
				<DeviceId Name="DrumGroupDevice" />
			</AbletonDefaultPresetRef>
		</PresetRef>
		<BranchPresets />
		<ReturnBranchPresets />
	</GroupDevicePreset>
</Ableton>
`;

export const ABLETON_BRANCH_TEMPLATE_XML = `
<?xml version="1.0" encoding="UTF-8"?>
			<DrumBranchPreset Id="107">
				<Name Value="" />
				<IsSoloed Value="false" />
				<DevicePresets>
					<AbletonDevicePreset Id="0">
						<OverwriteProtectionNumber Value="2816" />
						<Device>
							<OriginalSimpler Id="0">
								<LomId Value="0" />
								<LomIdView Value="0" />
								<IsExpanded Value="true" />
								<On>
									<LomId Value="0" />
									<Manual Value="true" />
									<AutomationTarget Id="0">
										<LockEnvelope Value="0" />
									</AutomationTarget>
									<MidiCCOnOffThresholds>
										<Min Value="64" />
										<Max Value="127" />
									</MidiCCOnOffThresholds>
								</On>
								<ModulationSourceCount Value="0" />
								<ParametersListWrapper LomId="0" />
								<Pointee Id="0" />
								<LastSelectedTimeableIndex Value="0" />
								<LastSelectedClipEnvelopeIndex Value="0" />
								<LastPresetRef>
									<Value>
										<AbletonDefaultPresetRef Id="0">
											<FileRef>
												<RelativePathType Value="0" />
												<RelativePath Value="" />
												<Path Value="" />
												<Type Value="1" />
												<LivePackName Value="" />
												<LivePackId Value="" />
												<OriginalFileSize Value="0" />
												<OriginalCrc Value="0" />
											</FileRef>
											<DeviceId Name="OriginalSimpler" />
										</AbletonDefaultPresetRef>
									</Value>
								</LastPresetRef>
								<LockedScripts />
								<IsFolded Value="false" />
								<ShouldShowPresetName Value="true" />
								<UserName Value="" />
								<Annotation Value="" />
								<SourceContext>
									<Value />
								</SourceContext>
								<OverwriteProtectionNumber Value="2816" />
								<Player>
									<MultiSampleMap>
										<SampleParts>
											<MultiSamplePart Id="0" HasImportedSlicePoints="true" NeedsAnalysisData="true">
												<LomId Value="0" />
												<Name Value="56_Percussion_SP_76" />
												<Selection Value="true" />
												<IsActive Value="true" />
												<Solo Value="false" />
												<KeyRange>
													<Min Value="0" />
													<Max Value="127" />
													<CrossfadeMin Value="0" />
													<CrossfadeMax Value="127" />
												</KeyRange>
												<VelocityRange>
													<Min Value="1" />
													<Max Value="127" />
													<CrossfadeMin Value="1" />
													<CrossfadeMax Value="127" />
												</VelocityRange>
												<SelectorRange>
													<Min Value="0" />
													<Max Value="127" />
													<CrossfadeMin Value="0" />
													<CrossfadeMax Value="127" />
												</SelectorRange>
												<RootKey Value="60" />
												<Detune Value="0" />
												<TuneScale Value="100" />
												<Panorama Value="0" />
												<Volume Value="1" />
												<Link Value="false" />
												<SampleStart Value="0" />
												<SampleEnd Value="6436" />
												<SustainLoop>
													<Start Value="0" />
													<End Value="6436" />
													<Mode Value="0" />
													<Crossfade Value="0" />
													<Detune Value="0" />
												</SustainLoop>
												<ReleaseLoop>
													<Start Value="0" />
													<End Value="6436" />
													<Mode Value="3" />
													<Crossfade Value="0" />
													<Detune Value="0" />
												</ReleaseLoop>
												<SampleRef>
													<FileRef>
														<RelativePathType Value="6" />
														<RelativePath Value="Samples/Imported/56_Percussion_SP_76.wav" />
														<Path Value="C:/Users/Dani/Documents/Ableton/User Library/Samples/Imported/56_Percussion_SP_76.wav" />
														<Type Value="1" />
														<LivePackName Value="" />
														<LivePackId Value="" />
														<OriginalFileSize Value="39962" />
														<OriginalCrc Value="62277" />
													</FileRef>
													<LastModDate Value="1459434518" />
													<SourceContext>
														<SourceContext Id="0">
															<OriginalFileRef>
																<FileRef Id="1">
																	<RelativePathType Value="0" />
																	<RelativePath Value="" />
																	<Path Value="D:/DRUM SAMPLES GIANT/SAMPLEPHONICS/PERCS/Samplephonics - Afro Cuban Percussion/AfroCubanPercussion_Wav_SP/One Shots/56_Percussion_SP_76.wav" />
																	<Type Value="1" />
																	<LivePackName Value="" />
																	<LivePackId Value="" />
																	<OriginalFileSize Value="39962" />
																	<OriginalCrc Value="62277" />
																</FileRef>
															</OriginalFileRef>
															<BrowserContentPath Value="userfolder:D:%5CDRUM%20SAMPLES%20GIANT%5C#SAMPLEPHONICS:PERCS:Samplephonics%20-%20Afro%20Cuban%20Percussion:AfroCubanPercussion_Wav_SP:One%20Shots:56_Percussion_SP_76.wav" />
														</SourceContext>
													</SourceContext>
													<SampleUsageHint Value="0" />
													<DefaultDuration Value="6437" />
													<DefaultSampleRate Value="44100" />
												</SampleRef>
												<SlicingThreshold Value="100" />
												<SlicingBeatGrid Value="4" />
												<SlicingRegions Value="8" />
												<SlicingStyle Value="0" />
												<SampleWarpProperties>
													<WarpMarkers>
														<WarpMarker Id="0" SecTime="0" BeatTime="0" />
														<WarpMarker Id="1" SecTime="0.0156250005667221761" BeatTime="0.03125" />
													</WarpMarkers>
													<WarpMode Value="4" />
													<GranularityTones Value="30" />
													<GranularityTexture Value="65" />
													<FluctuationTexture Value="25" />
													<ComplexProFormants Value="100" />
													<ComplexProEnvelope Value="128" />
													<TransientResolution Value="6" />
													<TransientLoopMode Value="2" />
													<TransientEnvelope Value="100" />
													<IsWarped Value="false" />
													<Onsets>
														<UserOnsets />
														<HasUserOnsets Value="false" />
													</Onsets>
													<TimeSignature>
														<TimeSignatures>
															<RemoteableTimeSignature Id="0">
																<Numerator Value="4" />
																<Denominator Value="4" />
																<Time Value="0" />
															</RemoteableTimeSignature>
														</TimeSignatures>
													</TimeSignature>
													<BeatGrid>
														<FixedNumerator Value="1" />
														<FixedDenominator Value="16" />
														<GridIntervalPixel Value="20" />
														<Ntoles Value="2" />
														<SnapToGrid Value="true" />
														<Fixed Value="false" />
													</BeatGrid>
												</SampleWarpProperties>
												<SlicePoints />
												<ManualSlicePoints />
												<BeatSlicePoints />
												<RegionSlicePoints />
												<UseDynamicBeatSlices Value="true" />
												<UseDynamicRegionSlices Value="true" />
											</MultiSamplePart>
										</SampleParts>
										<LoadInRam Value="false" />
										<LayerCrossfade Value="0" />
										<SourceContext />
									</MultiSampleMap>
									<LoopModulators>
										<IsModulated Value="true" />
										<SampleStart>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</SampleStart>
										<SampleLength>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</SampleLength>
										<LoopOn>
											<LomId Value="0" />
											<Manual Value="false" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<MidiCCOnOffThresholds>
												<Min Value="64" />
												<Max Value="127" />
											</MidiCCOnOffThresholds>
										</LoopOn>
										<LoopLength>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</LoopLength>
										<LoopFade>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</LoopFade>
									</LoopModulators>
									<Reverse>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</Reverse>
									<Snap>
										<LomId Value="0" />
										<Manual Value="true" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</Snap>
									<SampleSelector>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="127" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</SampleSelector>
									<SubOsc>
										<IsOn>
											<LomId Value="0" />
											<Manual Value="false" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<MidiCCOnOffThresholds>
												<Min Value="64" />
												<Max Value="127" />
											</MidiCCOnOffThresholds>
										</IsOn>
										<Slot>
											<Value />
										</Slot>
									</SubOsc>
									<InterpolationMode Value="2" />
									<UseConstPowCrossfade Value="true" />
								</Player>
								<Pitch>
									<TransposeKey>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-48" />
											<Max Value="48" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</TransposeKey>
									<TransposeFine>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-50" />
											<Max Value="50" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</TransposeFine>
									<PitchLfoAmount>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</PitchLfoAmount>
									<Envelope>
										<IsOn>
											<LomId Value="0" />
											<Manual Value="false" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<MidiCCOnOffThresholds>
												<Min Value="64" />
												<Max Value="127" />
											</MidiCCOnOffThresholds>
										</IsOn>
										<Slot>
											<Value />
										</Slot>
									</Envelope>
									<ScrollPosition Value="-1073741824" />
								</Pitch>
								<Filter>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</Filter>
								<Shaper>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</Shaper>
								<VolumeAndPan>
									<Volume>
										<LomId Value="0" />
										<Manual Value="-12" />
										<MidiControllerRange>
											<Min Value="-36" />
											<Max Value="36" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</Volume>
									<VolumeVelScale>
										<LomId Value="0" />
										<Manual Value="0.4499999881" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</VolumeVelScale>
									<VolumeKeyScale>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-1" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</VolumeKeyScale>
									<VolumeLfoAmount>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</VolumeLfoAmount>
									<Panorama>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-1" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</Panorama>
									<PanoramaKeyScale>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-1" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</PanoramaKeyScale>
									<PanoramaRnd>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</PanoramaRnd>
									<PanoramaLfoAmount>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="1" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</PanoramaLfoAmount>
									<Envelope>
										<AttackTime>
											<LomId Value="0" />
											<Manual Value="0.1000000015" />
											<MidiControllerRange>
												<Min Value="0.1000000015" />
												<Max Value="20000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</AttackTime>
										<AttackLevel>
											<LomId Value="0" />
											<Manual Value="0.0003162277571" />
											<MidiControllerRange>
												<Min Value="0.0003162277571" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</AttackLevel>
										<AttackSlope>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="-1" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</AttackSlope>
										<DecayTime>
											<LomId Value="0" />
											<Manual Value="300" />
											<MidiControllerRange>
												<Min Value="1" />
												<Max Value="60000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</DecayTime>
										<DecayLevel>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="0.0003162277571" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</DecayLevel>
										<DecaySlope>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="-1" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</DecaySlope>
										<SustainLevel>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="0.0003162277571" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</SustainLevel>
										<ReleaseTime>
											<LomId Value="0" />
											<Manual Value="60000" />
											<MidiControllerRange>
												<Min Value="1" />
												<Max Value="60000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</ReleaseTime>
										<ReleaseLevel>
											<LomId Value="0" />
											<Manual Value="0.0003162277571" />
											<MidiControllerRange>
												<Min Value="0.0003162277571" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</ReleaseLevel>
										<ReleaseSlope>
											<LomId Value="0" />
											<Manual Value="1" />
											<MidiControllerRange>
												<Min Value="-1" />
												<Max Value="1" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</ReleaseSlope>
										<LoopMode>
											<LomId Value="0" />
											<Manual Value="0" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
										</LoopMode>
										<LoopTime>
											<LomId Value="0" />
											<Manual Value="100" />
											<MidiControllerRange>
												<Min Value="0.200000003" />
												<Max Value="20000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</LoopTime>
										<RepeatTime>
											<LomId Value="0" />
											<Manual Value="3" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="14" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</RepeatTime>
										<TimeVelScale>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="-100" />
												<Max Value="100" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</TimeVelScale>
										<CurrentOverlay Value="0" />
									</Envelope>
									<OneShotEnvelope>
										<FadeInTime>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="2000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</FadeInTime>
										<SustainMode>
											<LomId Value="0" />
											<Manual Value="0" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
										</SustainMode>
										<FadeOutTime>
											<LomId Value="0" />
											<Manual Value="0.1000000015" />
											<MidiControllerRange>
												<Min Value="0" />
												<Max Value="2000" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</FadeOutTime>
									</OneShotEnvelope>
								</VolumeAndPan>
								<AuxEnv>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</AuxEnv>
								<Lfo>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</Lfo>
								<AuxLfos.0>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</AuxLfos.0>
								<AuxLfos.1>
									<IsOn>
										<LomId Value="0" />
										<Manual Value="false" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<MidiCCOnOffThresholds>
											<Min Value="64" />
											<Max Value="127" />
										</MidiCCOnOffThresholds>
									</IsOn>
									<Slot>
										<Value />
									</Slot>
								</AuxLfos.1>
								<KeyDst>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
								</KeyDst>
								<VelDst>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
								</VelDst>
								<RelVelDst>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
								</RelVelDst>
								<MidiCtrl.0>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.0>
								<MidiCtrl.1>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.1>
								<MidiCtrl.2>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.2>
								<MidiCtrl.3>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.3>
								<MidiCtrl.4>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.4>
								<MidiCtrl.5>
									<ModConnections.0>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.0>
									<ModConnections.1>
										<Amount Value="0" />
										<Connection Value="0" />
									</ModConnections.1>
									<Feedback Value="0" />
								</MidiCtrl.5>
								<Globals>
									<NumVoices Value="2" />
									<NumVoicesEnvTimeControl Value="false" />
									<RetriggerMode Value="true" />
									<ModulationResolution Value="2" />
									<SpreadAmount>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="0" />
											<Max Value="100" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</SpreadAmount>
									<KeyZoneShift>
										<LomId Value="0" />
										<Manual Value="0" />
										<MidiControllerRange>
											<Min Value="-48" />
											<Max Value="48" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</KeyZoneShift>
									<PortamentoMode>
										<LomId Value="0" />
										<Manual Value="0" />
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
									</PortamentoMode>
									<PortamentoTime>
										<LomId Value="0" />
										<Manual Value="50" />
										<MidiControllerRange>
											<Min Value="0.1000000015" />
											<Max Value="10000" />
										</MidiControllerRange>
										<AutomationTarget Id="0">
											<LockEnvelope Value="0" />
										</AutomationTarget>
										<ModulationTarget Id="0">
											<LockEnvelope Value="0" />
										</ModulationTarget>
									</PortamentoTime>
									<PitchBendRange Value="5" />
									<MpePitchBendRange Value="48" />
									<ScrollPosition Value="0" />
									<EnvScale>
										<EnvTime>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="-100" />
												<Max Value="100" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</EnvTime>
										<EnvTimeKeyScale>
											<LomId Value="0" />
											<Manual Value="0" />
											<MidiControllerRange>
												<Min Value="-100" />
												<Max Value="100" />
											</MidiControllerRange>
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<ModulationTarget Id="0">
												<LockEnvelope Value="0" />
											</ModulationTarget>
										</EnvTimeKeyScale>
										<EnvTimeIncludeAttack>
											<LomId Value="0" />
											<Manual Value="true" />
											<AutomationTarget Id="0">
												<LockEnvelope Value="0" />
											</AutomationTarget>
											<MidiCCOnOffThresholds>
												<Min Value="64" />
												<Max Value="127" />
											</MidiCCOnOffThresholds>
										</EnvTimeIncludeAttack>
									</EnvScale>
									<IsSimpler Value="true" />
									<PlaybackMode Value="1" />
									<LegacyMode Value="false" />
								</Globals>
								<ViewSettings>
									<SelectedPage Value="0" />
									<ZoneEditorVisible Value="false" />
									<Seconds Value="false" />
									<SelectedSampleChannel Value="0" />
									<VerticalSampleZoom Value="1" />
									<IsAutoSelectEnabled Value="false" />
									<SimplerBreakoutVisible Value="false" />
								</ViewSettings>
								<SimplerSlicing>
									<PlaybackMode Value="0" />
								</SimplerSlicing>
							</OriginalSimpler>
						</Device>
						<PresetRef>
							<AbletonDefaultPresetRef Id="0">
								<FileRef>
									<RelativePathType Value="0" />
									<RelativePath Value="" />
									<Path Value="" />
									<Type Value="1" />
									<LivePackName Value="" />
									<LivePackId Value="" />
									<OriginalFileSize Value="0" />
									<OriginalCrc Value="0" />
								</FileRef>
								<DeviceId Name="OriginalSimpler" />
							</AbletonDefaultPresetRef>
						</PresetRef>
					</AbletonDevicePreset>
				</DevicePresets>
				<MixerPreset>
					<AbletonDevicePreset Id="0">
						<OverwriteProtectionNumber Value="2816" />
						<Device>
							<AudioBranchMixerDevice Id="0">
								<LomId Value="0" />
								<LomIdView Value="0" />
								<IsExpanded Value="true" />
								<On>
									<LomId Value="0" />
									<Manual Value="true" />
									<AutomationTarget Id="0">
										<LockEnvelope Value="0" />
									</AutomationTarget>
									<MidiCCOnOffThresholds>
										<Min Value="64" />
										<Max Value="127" />
									</MidiCCOnOffThresholds>
								</On>
								<ModulationSourceCount Value="0" />
								<ParametersListWrapper LomId="0" />
								<Pointee Id="0" />
								<LastSelectedTimeableIndex Value="0" />
								<LastSelectedClipEnvelopeIndex Value="0" />
								<LastPresetRef>
									<Value />
								</LastPresetRef>
								<LockedScripts />
								<IsFolded Value="false" />
								<ShouldShowPresetName Value="true" />
								<UserName Value="" />
								<Annotation Value="" />
								<SourceContext>
									<Value />
								</SourceContext>
								<OverwriteProtectionNumber Value="2816" />
								<Speaker>
									<LomId Value="0" />
									<Manual Value="true" />
									<AutomationTarget Id="0">
										<LockEnvelope Value="0" />
									</AutomationTarget>
									<MidiCCOnOffThresholds>
										<Min Value="64" />
										<Max Value="127" />
									</MidiCCOnOffThresholds>
								</Speaker>
								<Volume>
									<LomId Value="0" />
									<Manual Value="1" />
									<MidiControllerRange>
										<Min Value="0.0003162277571" />
										<Max Value="1.99526238" />
									</MidiControllerRange>
									<AutomationTarget Id="0">
										<LockEnvelope Value="0" />
									</AutomationTarget>
									<ModulationTarget Id="0">
										<LockEnvelope Value="0" />
									</ModulationTarget>
								</Volume>
								<Panorama>
									<LomId Value="0" />
									<Manual Value="0" />
									<MidiControllerRange>
										<Min Value="-1" />
										<Max Value="1" />
									</MidiControllerRange>
									<AutomationTarget Id="0">
										<LockEnvelope Value="0" />
									</AutomationTarget>
									<ModulationTarget Id="0">
										<LockEnvelope Value="0" />
									</ModulationTarget>
								</Panorama>
								<SendInfos />
								<RoutingHelper>
									<Routable>
										<Target Value="AudioOut/None" />
										<UpperDisplayString Value="No Output" />
										<LowerDisplayString Value="" />
									</Routable>
									<TargetEnum Value="0" />
								</RoutingHelper>
								<SendsListWrapper LomId="0" />
							</AudioBranchMixerDevice>
						</Device>
						<PresetRef>
							<AbletonDefaultPresetRef Id="0">
								<FileRef>
									<RelativePathType Value="0" />
									<RelativePath Value="" />
									<Path Value="" />
									<Type Value="1" />
									<LivePackName Value="" />
									<LivePackId Value="" />
									<OriginalFileSize Value="0" />
									<OriginalCrc Value="0" />
								</FileRef>
								<DeviceId Name="AudioBranchMixerDevice" />
							</AbletonDefaultPresetRef>
						</PresetRef>
					</AbletonDevicePreset>
				</MixerPreset>
				<BranchSelectorRange>
					<Min Value="0" />
					<Max Value="0" />
					<CrossfadeMin Value="0" />
					<CrossfadeMax Value="0" />
				</BranchSelectorRange>
				<SessionViewBranchWidth Value="55" />
				<DocumentColorIndex Value="11" />
				<AutoColored Value="true" />
				<AutoColorScheme Value="0" />
				<SourceContext>
					<SourceContext Id="0">
						<OriginalFileRef>
							<FileRef Id="1">
								<RelativePathType Value="0" />
								<RelativePath Value="" />
								<Path Value="D:/DRUM SAMPLES GIANT/SAMPLEPHONICS/PERCS/Samplephonics - Afro Cuban Percussion/AfroCubanPercussion_Wav_SP/One Shots/56_Percussion_SP_76.wav" />
								<Type Value="1" />
								<LivePackName Value="" />
								<LivePackId Value="" />
								<OriginalFileSize Value="0" />
								<OriginalCrc Value="0" />
							</FileRef>
						</OriginalFileRef>
						<BrowserContentPath Value="userfolder:D:%5CDRUM%20SAMPLES%20GIANT%5C#SAMPLEPHONICS:PERCS:Samplephonics%20-%20Afro%20Cuban%20Percussion:AfroCubanPercussion_Wav_SP:One%20Shots:56_Percussion_SP_76.wav" />
					</SourceContext>
				</SourceContext>
				<ZoneSettings>
					<ReceivingNote Value="1" />
					<SendingNote Value="60" />
					<ChokeGroup Value="1" />
				</ZoneSettings>
			</DrumBranchPreset>`;
