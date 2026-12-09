import { useRoute, type RouteProp } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppBar } from '@/components/layout/AppBar';
import { PaperPane } from '@/components/layout/PaperPane';
import { Screen } from '@/components/layout/Screen';
import { showToast } from '@/components/overlay';
import { Button } from '@/components/ui/Button';
import { ContentUnavailable } from '@/components/ui/ContentUnavailable';
import { Input } from '@/components/ui/Input';
import { Loading } from '@/components/ui/Loading';
import { Section } from '@/components/ui/Section';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { pluginQueryKey, usePlugin } from '@/core/plugin';
import { space } from '@/design';
import { useBackAction } from '@/hooks/useBackAction';
import { useT } from '@/i18n';
import { claim } from '@/infra/stash';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

import { updatePatch } from './lib/updatePatch';

import type { PlaylistItemBase } from '@/types';

export type PluginUserPlaylistEditorParams = { ticket: string };

export default function PluginUserPlaylistEditorScreen() {
    const t = useT();
    const back = useBackAction();
    const queryClient = useQueryClient();
    const route = useRoute<
        RouteProp<
            {
                PluginUserPlaylistEditor: PluginUserPlaylistEditorParams;
            },
            'PluginUserPlaylistEditor'
        >
    >();
    const { ticket } = route.params;
    const [claimed, setClaimed] = useState<{
        ticket: string;
        item: PlaylistItemBase | undefined;
    }>();
    useEffect(() => {
        setClaimed({ ticket, item: claim<PlaylistItemBase>(ticket) });
    }, [ticket]);

    const item = claimed?.ticket === ticket ? claimed.item : undefined;
    const plugin = usePlugin(item?.platform ?? '');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [isPublic, setIsPublic] = useState(false);
    const [draftTicket, setDraftTicket] = useState<string>();
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const queryKeys = useMemo(
        () =>
            item && plugin
                ? [
                      pluginQueryKey(
                          item.platform,
                          'playlistInfo',
                          plugin.hash,
                          item.id,
                      ),
                      pluginQueryKey(
                          item.platform,
                          'collectionPlaylists',
                          plugin.hash,
                          'local',
                      ),
                      pluginQueryKey(
                          item.platform,
                          'collectionPlaylists',
                          plugin.hash,
                          'starred',
                      ),
                  ]
                : [],
        [item, plugin],
    );

    useEffect(() => {
        if (!item || draftTicket === ticket) return;
        setTitle(typeof item.title === 'string' ? item.title : '');
        setDescription(
            typeof item.description === 'string' ? item.description : '',
        );
        setIsPublic(item.isPublic === true);
        setDraftTicket(ticket);
    }, [draftTicket, item, ticket]);

    if (claimed?.ticket !== ticket) {
        return (
            <Screen edges={[]}>
                <Loading variant="fullscreen" />
            </Screen>
        );
    }
    if (!item || !plugin) {
        return (
            <Screen edges={[]}>
                <AppBar
                    title={t('pluginUserPlaylistEditor.title')}
                    leading={back}
                />
                <ContentUnavailable
                    icon="triangle-alert"
                    title={t('feedback.loadFailed')}
                />
            </Screen>
        );
    }

    const canUpdate = plugin.supportedMethods.has('updateUserPlaylist');
    const canDelete = plugin.supportedMethods.has('deleteUserPlaylist');
    const hasChanges =
        title.trim() !== (typeof item.title === 'string' ? item.title : '') ||
        description !==
            (typeof item.description === 'string' ? item.description : '') ||
        isPublic !== (item.isPublic === true);
    const invalidate = async () => {
        await Promise.all(
            queryKeys.map(queryKey =>
                queryClient.invalidateQueries({ queryKey }),
            ),
        );
    };

    const save = async () => {
        if (!canUpdate || saving || !title.trim()) return;
        setSaving(true);
        const patch = updatePatch(item, title, description, isPublic);
        try {
            await plugin.methods.updateUserPlaylist(item, patch);
            await invalidate();
            showToast(t('feedback.saved'));
            back.onPress();
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!canDelete || deleting) return;
        const confirmed = await showConfirmDialog({
            title: t('pluginUserPlaylistEditor.deleteTitle'),
            message: t('pluginUserPlaylistEditor.deleteMessage', {
                name: title || t('media.unknownTitle'),
            }),
            confirmText: t('common.delete'),
            danger: true,
        });
        if (!confirmed) return;
        setDeleting(true);
        try {
            await plugin.methods.deleteUserPlaylist(item);
            await invalidate();
            back.onPress();
        } catch {
            showToast(t('feedback.operationFailed'), { type: 'error' });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <Screen edges={['bottom']}>
            <AppBar
                title={t('pluginUserPlaylistEditor.title')}
                leading={back}
            />
            <PaperPane width="reading" style={styles.pane}>
                <ScrollView contentContainerStyle={styles.content}>
                    {!canUpdate ? (
                        <Text color="textSecondary">
                            {t('pluginUserPlaylistEditor.readOnly')}
                        </Text>
                    ) : null}
                    <Section title={t('pluginUserPlaylistEditor.name')}>
                        <Input
                            value={title}
                            onChangeText={setTitle}
                            accessibilityLabel={t(
                                'pluginUserPlaylistEditor.name',
                            )}
                            disabled={!canUpdate || saving}
                        />
                    </Section>
                    <Section title={t('pluginUserPlaylistEditor.description')}>
                        <Input
                            value={description}
                            onChangeText={setDescription}
                            accessibilityLabel={t(
                                'pluginUserPlaylistEditor.description',
                            )}
                            multiline
                            minRows={3}
                            maxRows={5}
                            disabled={!canUpdate || saving}
                        />
                    </Section>
                    <Section title={t('pluginUserPlaylistEditor.visibility')}>
                        <View style={styles.switchRow}>
                            <Text>{t('pluginUserPlaylistEditor.public')}</Text>
                            <Switch
                                checked={isPublic}
                                onChange={setIsPublic}
                                disabled={!canUpdate || saving}
                                accessibilityLabel={t(
                                    'pluginUserPlaylistEditor.public',
                                )}
                            />
                        </View>
                    </Section>
                    {canUpdate ? (
                        <Button
                            variant="filled"
                            disabled={!hasChanges || !title.trim() || saving}
                            loading={saving}
                            onPress={() => {
                                save().catch(() => {});
                            }}
                        >
                            {t('common.save')}
                        </Button>
                    ) : null}
                    {canDelete ? (
                        <Button
                            variant="outline"
                            tone="danger"
                            disabled={deleting}
                            loading={deleting}
                            onPress={() => {
                                remove().catch(() => {});
                            }}
                        >
                            {t('common.delete')}
                        </Button>
                    ) : null}
                </ScrollView>
            </PaperPane>
        </Screen>
    );
}

const styles = StyleSheet.create({
    pane: { flex: 1 },
    content: { padding: space.lg, gap: space.xl },
    switchRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
});
